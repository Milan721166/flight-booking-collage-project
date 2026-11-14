import '../src/config/env.js';
import { randomBytes,randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { hash } from 'bcryptjs';
import { db } from '../src/database/client.js';
import { schedulingService } from '../src/modules/scheduling/service.js';
import { getSite,siteSchema } from '../src/modules/admin/content.js';

async function main(){
 const admin=await db.user.findUniqueOrThrow({where:{email:'admin@aerocore.local'}});
 const airportInputs=[
  {iata:'DEL',icao:'VIDP',name:'Delhi Airport',country:'India',timezone:'Asia/Kolkata',latitude:28.5562,longitude:77.1},
  {iata:'BOM',icao:'VABB',name:'Mumbai Airport',country:'India',timezone:'Asia/Kolkata',latitude:19.0896,longitude:72.8656},
  {iata:'DXB',icao:'OMDB',name:'Dubai Airport',country:'United Arab Emirates',timezone:'Asia/Dubai',latitude:25.2532,longitude:55.3657},
 ];
 const airports=[];
 for(const a of airportInputs)airports.push(await db.airport.upsert({where:{iata:a.iata},update:{},create:a}));
 const resources=[];
 for(const airport of airports){
  const terminal=await db.terminal.upsert({where:{airportId_code:{airportId:airport.id,code:'T1'}},update:{},create:{airportId:airport.id,code:'T1',capacity:1500}});
  const gate=await db.gate.upsert({where:{terminalId_code:{terminalId:terminal.id,code:'B01'}},update:{},create:{terminalId:terminal.id,code:'B01',category:'E',boardingBridge:true,status:'AVAILABLE'}});
  const runway=await db.runway.upsert({where:{airportId_code:{airportId:airport.id,code:'09/27'}},update:{},create:{airportId:airport.id,code:'09/27',lengthMeters:3800,status:'AVAILABLE'}});
  await db.reservableResource.upsert({where:{gateId:gate.id},update:{},create:{gateId:gate.id}});
  await db.reservableResource.upsert({where:{runwayId:runway.id},update:{},create:{runwayId:runway.id}});
  resources.push({gateId:gate.id,runwayId:runway.id});
 }
 const narrow=await db.aircraftType.upsert({where:{code:'A320'},update:{},create:{code:'A320',manufacturer:'Airbus',model:'A320',category:'C',seatingCapacity:180,turnaroundMinutes:45}});
 const wide=await db.aircraftType.upsert({where:{code:'B77W'},update:{},create:{code:'B77W',manufacturer:'Boeing',model:'777-300ER',category:'E',seatingCapacity:360,turnaroundMinutes:45}});
 const configs=[
  {code:'AI',name:'Air India',country:'India',registration:'VT-TEST',type:narrow,origin:0,destination:1,duration:120},
  {code:'6E',name:'IndiGo',country:'India',registration:'VT-READY',type:narrow,origin:1,destination:2,duration:180},
  {code:'EK',name:'Emirates',country:'United Arab Emirates',registration:'A6-READY',type:wide,origin:2,destination:0,duration:210},
 ];
 const simulation=(await db.systemSetting.findUnique({where:{key:'simulation'}}))?.value;
 let now=new Date();
 if(simulation&&typeof simulation==='object'&&!Array.isArray(simulation)&&simulation.enabled===true&&typeof simulation.clock==='string'&&Number.isFinite(+new Date(simulation.clock)))now=new Date(Math.max(+now,+new Date(simulation.clock)));
 const start=new Date(now);start.setUTCHours(0,0,0,0);start.setUTCDate(start.getUTCDate()+1);
 let created=0;let existing=0;
 for(const [index,cfg] of configs.entries()){
  const airline=await db.airline.upsert({where:{code:cfg.code},update:{},create:{code:cfg.code,name:cfg.name,country:cfg.country,contactEmail:`support@${cfg.code.toLowerCase()}.example.invalid`}});
  const aircraft=await db.aircraft.upsert({where:{registration:cfg.registration},update:{},create:{registration:cfg.registration,airlineId:airline.id,typeId:cfg.type.id,status:'AVAILABLE'}});
  if(aircraft.airlineId!==airline.id||aircraft.typeId!==cfg.type.id)throw new Error(`Existing ${cfg.registration} differs from setup; choose another registration before seeding.`);
  await db.reservableResource.upsert({where:{aircraftId:aircraft.id},update:{},create:{aircraftId:aircraft.id}});
  if(!await db.seat.count({where:{aircraftId:aircraft.id}})){
   const columns=cfg.type.category>='E'?'ABCDEFGHJK':'ABCDEF';
   await db.seat.createMany({data:Array.from({length:cfg.type.seatingCapacity},(_,i)=>({aircraftId:aircraft.id,number:`${Math.floor(i/columns.length)+1}${columns[i%columns.length]}`,cabin:'ECONOMY'}))});
  }
  for(let direction=0;direction<2;direction++){
   const origin=direction?cfg.destination:cfg.origin;const destination=direction?cfg.origin:cfg.destination;
   const number=String(100+index*2+direction);
   const route=await db.flight.upsert({where:{airlineId_number:{airlineId:airline.id,number}},update:{},create:{airlineId:airline.id,number,originId:airports[origin].id,destinationId:airports[destination].id,international:airports[origin].country!==airports[destination].country}});
   if(route.originId!==airports[origin].id||route.destinationId!==airports[destination].id)throw new Error(`Existing ${cfg.code} ${number} has a different route; it was not overwritten.`);
   for(let day=0;day<7;day++){
    const departure=new Date(+start+day*86400000+(8+index+direction*6)*3600000);
    if(await db.flightSchedule.findUnique({where:{flightId_scheduledDeparture:{flightId:route.id,scheduledDeparture:departure}}})){existing++;continue;}
    await schedulingService.create({flightId:route.id,aircraftId:aircraft.id,...resources[origin],departure:departure.toISOString(),arrival:new Date(+departure+cfg.duration*60000).toISOString()},admin.id);
    created++;
   }
  }
 }
 if(!await db.user.findUnique({where:{email:'public-bookings@aerocore.local'}}))await db.user.upsert({where:{email:'public-bookings@aerocore.local'},update:{},create:{email:'public-bookings@aerocore.local',displayName:'Public booking service',passwordHash:await hash(randomBytes(48).toString('hex'),12)}});
 await db.systemSetting.upsert({where:{key:'simulation'},update:{},create:{key:'simulation',value:{enabled:false,clock:new Date().toISOString()}}});
 if(!await db.systemSetting.findUnique({where:{key:'booking-site'}})){
  const site=siteSchema.parse(JSON.parse(await readFile(new URL('../src/modules/admin/site-defaults.json',import.meta.url),'utf8')));
  const cities=['New Delhi','Mumbai','Dubai'];
  site.destinations=airports.map((a,i)=>({id:randomUUID(),airportId:a.id,city:cities[i],description:`Explore ${cities[i]}.`,imageUrl:site.hero.imageUrl,enabled:true}));
  await db.systemSetting.upsert({where:{key:'booking-site'},update:{},create:{key:'booking-site',value:site}});
 }
 await getSite();
 console.log(JSON.stringify({createdSchedules:created,existingSchedules:existing,airports:await db.airport.count(),airlines:await db.airline.count(),aircraft:await db.aircraft.count(),seats:await db.seat.count(),routes:await db.flight.count(),schedules:await db.flightSchedule.count(),bookings:await db.booking.count(),firstDeparture:start.toISOString()}));
 console.log('Booking setup saved in MySQL. Existing records and admin password were preserved; no passenger bookings were seeded.');
}
main().catch(error=>{console.error(error instanceof Error?error.message:'Setup failed');process.exitCode=1;}).finally(()=>db.$disconnect());
