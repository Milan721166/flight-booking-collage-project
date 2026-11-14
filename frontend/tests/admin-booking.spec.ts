import { test,expect } from '@playwright/test';

test('admin creates a flight and both channels reserve the same inventory',async({page,context,request})=>{
  test.setTimeout(180000);
  const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));
  const login=await request.post('/api/v1/auth/demo');expect(login.ok()).toBeTruthy();
  const headers={Authorization:`Bearer ${(await login.json()).data.accessToken}`};
  const api='/api/v1/admin';
  const schedules=(await (await request.get(`${api}/schedules`,{headers})).json()).data;
  const source=schedules.find((s:any)=>s.number==='AI 100');expect(source).toBeTruthy();
  const catalog=(await (await request.get(`${api}/catalog`,{headers})).json()).data;
  const airline=catalog.choices.airlines.find((a:any)=>a.label.startsWith('AI ·'));
  const origin=catalog.choices.airports.find((a:any)=>a.label.startsWith('DEL ·'));
  const destination=catalog.choices.airports.find((a:any)=>a.label.startsWith('BOM ·'));
  const number=`t${Date.now()}`;let routeId='';let scheduleId='';
  try{
    await page.goto('/staff');await page.getByRole('button',{name:'Open demo workspace'}).click();
    await page.getByRole('link',{name:'Administration',exact:true}).click();
    await page.getByRole('button',{name:'Flight routes',exact:true}).click();
    await page.getByRole('button',{name:'Add record',exact:true}).click();
    await page.getByLabel('Flight number',{exact:true}).fill(number);
    await page.getByLabel('Airline',{exact:true}).selectOption(airline.id);
    await page.getByLabel('Origin airport',{exact:true}).selectOption(origin.id);
    await page.getByLabel('Destination airport',{exact:true}).selectOption(destination.id);
    await page.getByRole('button',{name:'Save changes',exact:true}).click();
    await expect(page.getByRole('dialog')).toHaveCount(0);
    routeId=(await (await request.get(`${api}/routes`,{headers})).json()).data.find((r:any)=>r.number===number).id;
    await page.getByRole('button',{name:'Flight schedules',exact:true}).click();
    await page.getByRole('button',{name:'Add schedule',exact:true}).click();
    await page.getByLabel('Flight route',{exact:true}).selectOption(routeId);
    await page.getByLabel('Aircraft',{exact:true}).selectOption(source.aircraftId);
    await page.getByLabel('Departure gate',{exact:true}).selectOption(source.gateId);
    await page.getByLabel('Runway',{exact:true}).selectOption(source.runwayId);
    const departure=new Date(Date.now()+30*86400000);departure.setUTCHours(8,0,0,0);
    await page.getByLabel('Departure (UTC)',{exact:true}).fill(departure.toISOString().slice(0,16));
    await page.getByLabel('Arrival (UTC)',{exact:true}).fill(new Date(+departure+7200000).toISOString().slice(0,16));
    await page.getByRole('button',{name:'Save changes',exact:true}).click();
    await expect(page.getByRole('dialog')).toHaveCount(0);
    scheduleId=(await (await request.get(`${api}/schedules`,{headers})).json()).data.find((s:any)=>s.flightId===routeId).id;
    await page.getByRole('button',{name:'Reservations',exact:true}).click();
    await page.getByRole('button',{name:'Add reservation',exact:true}).click();
    await page.getByLabel('Flight schedule',{exact:true}).selectOption(scheduleId);
    await expect(page.getByLabel('Available seat').locator('option')).not.toHaveCount(1);
    await page.getByLabel('Available seat').selectOption({index:1});
    await page.getByLabel('Passenger name',{exact:true}).fill('Admin Test Traveller');
    await page.getByLabel('Email address',{exact:true}).fill(`admin-${number}@example.invalid`);
    await page.getByLabel('Nationality code',{exact:true}).fill('IN');
    await page.getByRole('button',{name:'Save changes',exact:true}).click();
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await expect(page.getByRole('cell',{name:`admin-${number}@example.invalid`,exact:true})).toBeVisible();
    const guest=await context.newPage();guest.on('pageerror',e=>errors.push(e.message));
    await guest.goto('/book');
    const card=guest.locator('.travel-flight-card').filter({hasText:`AI ${number}`});
    await expect(card).toContainText('179 seats available');
    await card.getByRole('button',{name:'Select flight'}).click();
    await expect(guest.getByRole('button',{name:'Seat 1A reserved',exact:true})).toBeDisabled();
    await guest.getByLabel('Full passenger name').fill('Public Test Traveller');
    await guest.getByLabel('Booking email address').fill(`public-${number}@example.invalid`);
    await guest.getByLabel('Nationality',{exact:true}).selectOption('IN');
    await guest.getByRole('button',{name:/Seat .* available/}).first().click();
    await guest.getByRole('button',{name:'Review reservation',exact:true}).click();
    await guest.getByRole('button',{name:'Confirm reservation',exact:true}).click();
    await expect(guest.getByText('Your simulated reservation is confirmed and saved.')).toBeVisible();
    await page.getByLabel('Search admin records').fill(`public-${number}`);
    await expect(page.getByRole('cell',{name:`public-${number}@example.invalid`,exact:true})).toBeVisible();
    await guest.screenshot({path:'../.artifacts/public-booking-confirmed.png',fullPage:true});
    expect(errors).toEqual([]);
    await guest.close();
  }finally{
    if(scheduleId){
      const bookings=(await (await request.get(`${api}/bookings`,{headers})).json()).data.filter((b:any)=>b.scheduleId===scheduleId);
      for(const b of bookings){expect((await request.post(`${api}/bookings/${b.id}/cancel`,{headers})).ok()).toBeTruthy();expect((await request.delete(`${api}/bookings/${b.id}`,{headers})).ok()).toBeTruthy();}
      expect((await request.delete(`${api}/schedules/${scheduleId}`,{headers})).ok()).toBeTruthy();
    }
    if(routeId)expect((await request.delete(`${api}/routes/${routeId}`,{headers})).ok()).toBeTruthy();
  }
});

test('public bootstrap displays loading and request failure without crashing',async({page})=>{
  const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));
  let release!:()=>void;const hold=new Promise<void>(resolve=>release=resolve);
  await page.route('**/api/v1/public/site',async route=>{await hold;await route.fulfill({status:503,json:{error:{message:'Website temporarily unavailable.'}}});});
  await page.goto('/book');await expect(page.getByText('Loading booking website…')).toBeVisible();release();
  await expect(page.getByRole('heading',{name:'Booking website unavailable'})).toBeVisible();
  await expect(page.getByRole('button',{name:'Try again'})).toBeVisible();expect(errors).toEqual([]);
});
