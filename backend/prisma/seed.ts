import 'dotenv/config';
import { PrismaClient } from '@prisma/client';
import { hash } from 'bcryptjs';
import { randomBytes, randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';

const db = new PrismaClient();
const roles = ['Super Administrator','Airport Administrator','Operations Manager','Flight Operations Officer','Airline Administrator','Terminal Manager','Gate Manager','Runway Manager','Ground Handling Supervisor','Check-in Officer','Security Officer','Maintenance Engineer','HR Manager','Finance Manager','Passenger'];
const grants: Record<string,string[]> = {
  'Super Administrator':['*'], 'Airport Administrator':['infrastructure.manage','operations.read','flights.manage'],
  'Operations Manager':['operations.read','flights.manage','scheduling.manage','ground.manage','analytics.read'],
  'Flight Operations Officer':['operations.read','flights.manage','scheduling.manage'],
  'Airline Administrator':['airline.own.manage'], 'Terminal Manager':['terminal.manage','operations.read'],
  'Gate Manager':['gate.manage','operations.read'], 'Runway Manager':['runway.manage','operations.read'],
  'Ground Handling Supervisor':['ground.manage','baggage.manage'], 'Check-in Officer':['checkin.manage','passenger.read'],
  'Security Officer':['boarding.verify'], 'Maintenance Engineer':['maintenance.manage'],
  'HR Manager':['staff.manage'], 'Finance Manager':['finance.manage','reports.read'], 'Passenger':['booking.own.manage']
};
async function main() {
  const password = process.env.DEMO_PASSWORD;
  if (!password || password.length < 12) throw new Error('Set DEMO_PASSWORD to at least 12 characters before seeding.');
  const passwordHash = await hash(password, 12);
  await db.$transaction(async tx => {
    for (const name of roles) {
      const role = await tx.role.upsert({where:{name},update:{},create:{name}});
      for (const key of grants[name]) {
        const permission = await tx.permission.upsert({where:{key},update:{},create:{key,description:`Stage 2 policy: ${key}`}});
        await tx.rolePermission.upsert({where:{roleId_permissionId:{roleId:role.id,permissionId:permission.id}},update:{},create:{roleId:role.id,permissionId:permission.id}});
      }
    }
    const user = await tx.user.upsert({where:{email:'admin@aerocore.local'},update:{},create:{email:'admin@aerocore.local',displayName:'Demo Administrator',passwordHash}});
    const role = await tx.role.findUniqueOrThrow({where:{name:'Super Administrator'}});
    await tx.userRole.upsert({where:{userId_roleId:{userId:user.id,roleId:role.id}},update:{},create:{userId:user.id,roleId:role.id}});
    const airports = [];
    for (const a of [
      {iata:'DEL',icao:'VIDP',name:'Indira Gandhi International Airport',timezone:'Asia/Kolkata',latitude:28.5562,longitude:77.1,country:'India'},
      {iata:'BOM',icao:'VABB',name:'Chhatrapati Shivaji Maharaj International Airport',timezone:'Asia/Kolkata',latitude:19.0896,longitude:72.8656,country:'India'},
      {iata:'DXB',icao:'OMDB',name:'Dubai International Airport',timezone:'Asia/Dubai',latitude:25.2532,longitude:55.3657,country:'United Arab Emirates'}
    ]) airports.push(await tx.airport.upsert({where:{iata:a.iata},update:{},create:a}));
    for (const [index, airport] of airports.entries()) {
      const terminal = await tx.terminal.upsert({where:{airportId_code:{airportId:airport.id,code:'T1'}},update:{},create:{airportId:airport.id,code:'T1',capacity:1500}});
      const gate = await tx.gate.upsert({where:{terminalId_code:{terminalId:terminal.id,code:'A01'}},update:{},create:{terminalId:terminal.id,code:'A01',category:'C'}});
      const runway = await tx.runway.upsert({where:{airportId_code:{airportId:airport.id,code:'09/27'}},update:{},create:{airportId:airport.id,code:'09/27',lengthMeters:3800}});
      for (const resource of [{gateId:gate.id},{runwayId:runway.id}]) {
        const found = await tx.reservableResource.findFirst({where:resource});
        if (!found) await tx.reservableResource.create({data:resource});
      }
      const airline = await tx.airline.upsert({where:{code:['AI','6E','EK'][index]},update:{},create:{code:['AI','6E','EK'][index],name:['Air India','IndiGo','Emirates'][index],country:airport.country}});
      const type = await tx.aircraftType.upsert({where:{code:index===2?'B77W':'A320'},update:{},create:{code:index===2?'B77W':'A320',manufacturer:index===2?'Boeing':'Airbus',model:index===2?'777-300ER':'A320',category:index===2?'E':'C',seatingCapacity:index===2?360:180}});
      const aircraft = await tx.aircraft.upsert({where:{registration:['VT-DEM','VT-DEX','A6-DEM'][index]},update:{},create:{registration:['VT-DEM','VT-DEX','A6-DEM'][index],airlineId:airline.id,typeId:type.id}});
      const aircraftResource = await tx.reservableResource.upsert({where:{aircraftId:aircraft.id},update:{},create:{aircraftId:aircraft.id}});
      const flight = await tx.flight.upsert({where:{airlineId_number:{airlineId:airline.id,number:`${100+index}`}},update:{},create:{airlineId:airline.id,number:`${100+index}`,originId:airport.id,destinationId:airports[(index+1)%3].id,international:index>0}});
      const departure = new Date(`2026-11-12T${String(8+index*3).padStart(2,'0')}:00:00Z`);
      const arrival = new Date(departure.getTime()+7200000);
      const schedule = await tx.flightSchedule.upsert({where:{flightId_scheduledDeparture:{flightId:flight.id,scheduledDeparture:departure}},update:{},create:{flightId:flight.id,scheduledDeparture:departure,scheduledArrival:arrival}});
      // The widebody demo aircraft is deliberately left unallocated: gate A01 is category C.
      if(index<2 && !await tx.flightAllocation.findFirst({where:{scheduleId:schedule.id}})) {
        await tx.flightAllocation.create({data:{scheduleId:schedule.id,aircraftId:aircraft.id,gateId:gate.id,runwayId:runway.id}});
        const resources = await tx.reservableResource.findMany({where:{OR:[{id:aircraftResource.id},{gateId:gate.id},{runwayId:runway.id}]}});
        for(const resource of resources) await tx.resourceReservation.create({data:{resourceId:resource.id,scheduleId:schedule.id,startsAt:departure,endsAt:resource.aircraftId?arrival:new Date(departure.getTime()+600000)}});
      }
      const seat = await tx.seat.upsert({where:{aircraftId_number:{aircraftId:aircraft.id,number:'12A'}},update:{},create:{aircraftId:aircraft.id,number:'12A',cabin:'ECONOMY'}});
      const passenger = await tx.passenger.upsert({where:{email:`demo${index}@example.invalid`},update:{},create:{email:`demo${index}@example.invalid`,name:`Simulated Passenger ${index+1}`,nationality:'IN'}});
      const booking = await tx.booking.upsert({where:{pnr:`DEMO0${index}`},update:{},create:{pnr:`DEMO0${index}`,scheduleId:schedule.id,createdById:user.id}});
      const bp = await tx.bookingPassenger.upsert({where:{bookingId_passengerId:{bookingId:booking.id,passengerId:passenger.id}},update:{},create:{bookingId:booking.id,passengerId:passenger.id}});
      await tx.seatAssignment.upsert({where:{bookingPassengerId:bp.id},update:{},create:{bookingPassengerId:bp.id,scheduleId:schedule.id,seatId:seat.id}});
      await tx.baggage.upsert({where:{tag:`DEMO-BAG-${index}`},update:{},create:{tag:`DEMO-BAG-${index}`,weightKg:18+index,status:'ACCEPTED',bookingPassengerId:bp.id}});
      const department = await tx.department.upsert({where:{airportId_name:{airportId:airport.id,name:'Ground Operations'}},update:{},create:{airportId:airport.id,name:'Ground Operations'}});
      const staffUser = await tx.user.upsert({where:{email:`staff${index}@aerocore.local`},update:{},create:{email:`staff${index}@aerocore.local`,displayName:`Demo Staff ${index}`,passwordHash}});
      await tx.staff.upsert({where:{employeeNumber:`DEMO-${index}`},update:{},create:{employeeNumber:`DEMO-${index}`,userId:staffUser.id,departmentId:department.id,qualifications:['Academic simulation only']}});
      if (!await tx.maintenanceSchedule.findFirst({where:{resourceId:aircraftResource.id}})) await tx.maintenanceSchedule.create({data:{resourceId:aircraftResource.id,startsAt:new Date('2026-11-13T02:00:00Z'),endsAt:new Date('2026-11-13T04:00:00Z'),kind:'PREVENTIVE',status:'DRAFT',description:'Simulated inspection; approval and reservation workflow arrives in Stage 6'}});
    }
    await tx.systemSetting.upsert({where:{key:'simulation'},update:{},create:{key:'simulation',value:{enabled:true,seedVersion:1,clock:'2026-11-12T07:00:00Z',notice:'Academic simulation; no live aviation data'}}});
    await tx.user.upsert({where:{email:'public-bookings@aerocore.local'},update:{},create:{email:'public-bookings@aerocore.local',displayName:'Public booking service',passwordHash:await hash(randomBytes(48).toString('hex'),12)}});
    for(const plane of await tx.aircraft.findMany({include:{type:true}})){
      const columns=plane.type.category>='E'?'ABCDEFGHJK':'ABCDEF';
      await tx.seat.createMany({data:Array.from({length:plane.type.seatingCapacity},(_,i)=>({aircraftId:plane.id,number:`${Math.floor(i/columns.length)+1}${columns[i%columns.length]}`,cabin:'ECONOMY'})),skipDuplicates:true});
    }
    const site=JSON.parse(await readFile(new URL('../src/modules/admin/site-defaults.json',import.meta.url),'utf8'));
    const cities:Record<string,string>={DEL:'New Delhi',BOM:'Mumbai',DXB:'Dubai'};
    site.destinations=airports.map(a=>({id:randomUUID(),airportId:a.id,city:cities[a.iata],description:`Explore ${cities[a.iata]}.`,imageUrl:site.hero.imageUrl,enabled:true}));
    await tx.systemSetting.upsert({where:{key:'booking-site'},update:{},create:{key:'booking-site',value:site}});
  }, {timeout:60000});
  console.log('Stage 1 demo seed complete. Identity records exist; login is implemented in Stage 2.');
}
main().catch(error=>{console.error(error);process.exitCode=1;}).finally(()=>db.$disconnect());
