import { randomInt } from 'node:crypto';
import { test,expect } from '@playwright/test';

test('admin delete buttons and linked-record deletion work across booking setup',async({page,request})=>{
 test.setTimeout(240000);
 const login=await request.post('/api/v1/auth/demo');expect(login.ok()).toBeTruthy();
 const headers={Authorization:`Bearer ${(await login.json()).data.accessToken}`};
 const root='/api/v1/admin';const created:{entity:string;id:string}[]=[];
 const post=async(entity:string,data:unknown)=>{
  const response=await request.post(`${root}/${entity}`,{headers,data});
  expect(response.status(),await response.text()).toBe(201);
  const row=(await response.json()).data;created.push({entity,id:row.id});return row;
 };
 const remove=async(entity:string,id:string)=>{
  const response=await request.delete(`${root}/${entity}/${id}`,{headers});expect(response.status(),await response.text()).toBe(200);
  created.splice(created.findIndex(r=>r.entity===entity&&r.id===id),1);
 };
 const code=()=>Array.from({length:3},()=>String.fromCharCode(65+randomInt(26))).join('');
 const suffix=Date.now();let bookingId='';
 try{
  const originCode=code();let destinationCode=code();while(destinationCode===originCode)destinationCode=code();
  const origin=await post('airports',{iata:originCode,icao:`X${originCode}`,name:`Delete test origin ${suffix}`,country:'India',timezone:'Asia/Kolkata',latitude:28,longitude:77});
  const destination=await post('airports',{iata:destinationCode,icao:`X${destinationCode}`,name:`Delete test destination ${suffix}`,country:'India',timezone:'Asia/Kolkata',latitude:19,longitude:72});
  const airline=await post('airlines',{code:originCode,name:`Delete test airline ${suffix}`,country:'India',contactEmail:null,logoUrl:null});
  const model=await post('aircraft-types',{code:`DELETE-${suffix}`,manufacturer:'Test',model:'Test six seats',category:'C',seatingCapacity:6,turnaroundMinutes:45});
  const aircraft=await post('aircraft',{registration:`TEST-${suffix}`,airlineId:airline.id,typeId:model.id,status:'AVAILABLE'});
  const terminal=await post('terminals',{code:'T1',airportId:origin.id,capacity:100});
  const gate=await post('gates',{code:'G1',terminalId:terminal.id,category:'C',boardingBridge:true,status:'AVAILABLE'});
  const runway=await post('runways',{code:'09/27',airportId:origin.id,lengthMeters:3800,status:'AVAILABLE'});
  const route=await post('routes',{number:`DELETE-${suffix}`,airlineId:airline.id,originId:origin.id,destinationId:destination.id,international:false});
  const departure=new Date(Date.now()+40*86400000);departure.setUTCHours(8,0,0,0);
  const schedule=await post('schedules',{flightId:route.id,aircraftId:aircraft.id,gateId:gate.id,runwayId:runway.id,departure:departure.toISOString(),arrival:new Date(+departure+7200000).toISOString()});
  await page.goto('/staff');await page.getByRole('button',{name:'Open demo workspace'}).click();
  await page.getByRole('link',{name:'Administration',exact:true}).click();
  for(const tab of ['Airports','Airlines','Aircraft models','Aircraft','Terminals','Gates','Runways','Flight routes','Flight schedules','Seat inventory']){
   await page.getByRole('button',{name:tab,exact:true}).click();
   await expect(page.getByRole('button',{name:/^Delete /}).first()).toBeVisible();
   await expect(page.getByRole('button',{name:/^Delete /}).first()).toHaveText('Delete');
  }
  const inventory=(await (await request.get(`/api/v1/public/flights/${schedule.id}/seats`)).json()).data;
  expect(inventory.seats).toHaveLength(6);
  const booking=await request.post(`${root}/bookings`,{headers,data:{scheduleId:schedule.id,seatId:inventory.seats[0].id,name:'Deletion Test',email:`delete-${suffix}@example.invalid`,nationality:'IN'}});
  expect(booking.status(),await booking.text()).toBe(201);
  bookingId=(await (await request.get(`${root}/bookings`,{headers})).json()).data.find((b:any)=>b.scheduleId===schedule.id).id;
  await page.getByRole('button',{name:'Reservations',exact:true}).click();
  await page.getByLabel('Search admin records').fill(`delete-${suffix}`);
  await page.getByRole('button',{name:'Delete Deletion Test',exact:true}).click();
  await page.getByRole('dialog').getByRole('button',{name:'Delete record',exact:true}).click();
  await expect(page.getByRole('alert')).toContainText('Cancel this reservation before deleting it');
  await page.getByRole('button',{name:'Keep record',exact:true}).click();
  for(const [entity,id] of [['schedules',schedule.id],['routes',route.id],['aircraft',aircraft.id]]){
   expect((await request.delete(`${root}/${entity}/${id}`,{headers})).status()).toBe(409);
  }
  expect((await request.post(`${root}/bookings/${bookingId}/cancel`,{headers})).status()).toBe(200);
  expect((await request.delete(`${root}/bookings/${bookingId}`,{headers})).status()).toBe(200);bookingId='';
  await remove('schedules',schedule.id);await remove('routes',route.id);
  await remove('aircraft',aircraft.id);
  const seats=(await (await request.get(`${root}/seats`,{headers})).json()).data;
  expect(seats.some((s:any)=>s.aircraftId===aircraft.id)).toBe(false);
  await remove('gates',gate.id);await remove('runways',runway.id);await remove('terminals',terminal.id);
  await remove('aircraft-types',model.id);await remove('airlines',airline.id);
  await remove('airports',destination.id);await remove('airports',origin.id);
 }finally{
  if(bookingId){await request.post(`${root}/bookings/${bookingId}/cancel`,{headers});await request.delete(`${root}/bookings/${bookingId}`,{headers});}
  for(const item of [...created].reverse())await request.delete(`${root}/${item.entity}/${item.id}`,{headers});
 }
});
