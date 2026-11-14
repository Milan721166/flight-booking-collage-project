import '../src/config/env.js';
import { db } from '../src/database/client.js';
import { reservationWindows } from '../src/modules/scheduling/policy.js';
if(!['127.0.0.1','localhost'].includes(new URL(process.env.DATABASE_URL!).hostname)) throw new Error('Preview seed is restricted to the local database.');
try {
  const routes=await db.flight.findMany({include:{airline:true}});
  for(const [i,flight] of routes.entries()) {
    const type=await db.aircraftType.findUniqueOrThrow({where:{code:flight.airline.code==='EK'?'B77W':'A320'}});
    const terminal=await db.terminal.findFirstOrThrow({where:{airportId:flight.originId}});
    const gate=await db.gate.upsert({where:{terminalId_code:{terminalId:terminal.id,code:'B02'}},update:{},create:{terminalId:terminal.id,code:'B02',category:'E'}});
    const runway=await db.runway.findFirstOrThrow({where:{airportId:flight.originId}});
    const aircraft=await db.aircraft.upsert({where:{registration:`DEMO-${flight.airline.code}`},update:{},create:{registration:`DEMO-${flight.airline.code}`,airlineId:flight.airlineId,typeId:type.id}});
    const gateResource=await db.reservableResource.upsert({where:{gateId:gate.id},update:{},create:{gateId:gate.id}});
    const aircraftResource=await db.reservableResource.upsert({where:{aircraftId:aircraft.id},update:{},create:{aircraftId:aircraft.id}});
    const runwayResource=await db.reservableResource.findUniqueOrThrow({where:{runwayId:runway.id}});
    for(let j=0;j<6;j++) {
      const departure=new Date(Date.UTC(2026,10,12,1+j*4,i*15));
      const arrival=new Date(+departure+90*60000);
      if(await db.flightSchedule.findUnique({where:{flightId_scheduledDeparture:{flightId:flight.id,scheduledDeparture:departure}}})) continue;
      await db.$transaction(async tx=>{
        const status=(['ARRIVED','ARRIVED','DEPARTED','BOARDING','DELAYED','SCHEDULED'] as const)[j];
        const schedule=await tx.flightSchedule.create({data:{flightId:flight.id,scheduledDeparture:departure,scheduledArrival:arrival,status,...(status==='DELAYED'?{estimatedDeparture:new Date(+departure+25*60000)}:{})}});
        await tx.flightAllocation.create({data:{scheduleId:schedule.id,aircraftId:aircraft.id,gateId:gate.id,runwayId:runway.id}});
        const windows=reservationWindows(departure,arrival);
        for(const [resourceId,window] of [[aircraftResource.id,windows.aircraft],[gateResource.id,windows.gate],[runwayResource.id,windows.runway]] as const) await tx.resourceReservation.create({data:{resourceId,scheduleId:schedule.id,...window,...(status==='ARRIVED'?{releasedAt:arrival}:{})}});
        await tx.flightStatusHistory.create({data:{scheduleId:schedule.id,status,reason:'Seeded academic simulation'}});
      });
    }
  }
  if(!await db.auditLog.findFirst({where:{action:'Simulation workspace initialized'}})) await db.auditLog.create({data:{action:'Simulation workspace initialized',entityType:'System',entityId:'preview',metadata:{source:'Fictional local demo dataset'}}});
  console.log('Local preview dataset ready.');
} finally { await db.$disconnect(); }
