import { FlightStatus, Prisma } from '@prisma/client';
import { db } from '../../database/client.js';
import { AppError } from '../../core/errors.js';
import { assertTransition, reservationWindows } from './policy.js';
export type ScheduleInput = {flightId:string;aircraftId:string;gateId:string;runwayId:string;departure:string;arrival:string};
export const schedulingService = {
  async create(input:ScheduleInput,actorId:string, edit?:{id:string;version:number}) {
    return db.$transaction(async tx=>{
      if(edit){
        await tx.$queryRaw(Prisma.sql`SELECT id FROM flight_schedules WHERE id = ${edit.id} FOR UPDATE`);
        const current=await tx.flightSchedule.findUniqueOrThrow({where:{id:edit.id}});
        if(current.version!==edit.version)throw new AppError(409,'Schedule changed. Refresh before editing.');
        if(!['SCHEDULED','DELAYED'].includes(current.status))throw new AppError(409,'Only scheduled or delayed flights can be rescheduled.');
        if(await tx.booking.count({where:{scheduleId:edit.id}}))throw new AppError(409,'This flight has reservations. Cancel or resolve them before changing its allocation.');
      }
      const [flight,aircraft,gate,runway] = await Promise.all([tx.flight.findUniqueOrThrow({where:{id:input.flightId}}),tx.aircraft.findUniqueOrThrow({where:{id:input.aircraftId},include:{type:true}}),tx.gate.findUniqueOrThrow({where:{id:input.gateId},include:{terminal:true}}),tx.runway.findUniqueOrThrow({where:{id:input.runwayId}})]);
      if(aircraft.airlineId!==flight.airlineId) throw new AppError(409,'Aircraft must belong to the operating airline.');
      if(gate.terminal.airportId!==flight.originId||runway.airportId!==flight.originId) throw new AppError(409,'Gate and runway must belong to the departure airport.');
      if(gate.category < aircraft.type.category) throw new AppError(409,`Gate category ${gate.category} cannot serve category ${aircraft.type.category} aircraft.`);
      if([aircraft.status,gate.status,runway.status].some(s=>s!=='AVAILABLE')) throw new AppError(409,'A selected resource is unavailable.');
      const resources = await tx.reservableResource.findMany({where:{OR:[{aircraftId:aircraft.id},{gateId:gate.id},{runwayId:runway.id}]},orderBy:{id:'asc'}});
      if(resources.length!==3) throw new AppError(409,'Resource reservation records are missing.');
      await tx.$queryRaw(Prisma.sql`SELECT id FROM reservable_resources WHERE id IN (${Prisma.join(resources.map(r=>r.id))}) ORDER BY id FOR UPDATE`);
      const windows = reservationWindows(new Date(input.departure),new Date(input.arrival));
      for(const resource of resources) {
        const window = resource.aircraftId?windows.aircraft:resource.gateId?windows.gate:windows.runway;
        const clash = await tx.resourceReservation.findFirst({where:{resourceId:resource.id,...(edit?{NOT:{scheduleId:edit.id}}:{}),releasedAt:null,startsAt:{lt:window.endsAt},endsAt:{gt:window.startsAt}}});
        const maintenance = await tx.maintenanceSchedule.findFirst({where:{resourceId:resource.id,status:'APPROVED',startsAt:{lt:window.endsAt},endsAt:{gt:window.startsAt}}});
        const aircraftMaintenance = resource.aircraftId?await tx.aircraftMaintenance.findFirst({where:{aircraftId:resource.aircraftId,approved:true,startsAt:{lt:window.endsAt},endsAt:{gt:window.startsAt}}}):null;
        if(clash||maintenance||aircraftMaintenance) throw new AppError(409,'Resource conflict detected. Choose a different time or available resource.',{resource:resource.aircraftId?'Aircraft':resource.gateId?'Gate':'Runway',nextAvailable:(clash??maintenance??aircraftMaintenance)?.endsAt});
      }
      if(edit){await tx.resourceReservation.updateMany({where:{scheduleId:edit.id,releasedAt:null},data:{releasedAt:new Date()}});await tx.flightAllocation.updateMany({where:{scheduleId:edit.id,active:true},data:{active:false}});}
      const schedule = edit?await tx.flightSchedule.update({where:{id:edit.id},data:{flightId:flight.id,scheduledDeparture:new Date(input.departure),scheduledArrival:new Date(input.arrival),estimatedDeparture:null,estimatedArrival:null,status:'SCHEDULED',version:{increment:1}}}):await tx.flightSchedule.create({data:{flightId:flight.id,scheduledDeparture:new Date(input.departure),scheduledArrival:new Date(input.arrival)}});
      await tx.flightAllocation.create({data:{scheduleId:schedule.id,aircraftId:aircraft.id,gateId:gate.id,runwayId:runway.id}});
      for(const resource of resources) await tx.resourceReservation.create({data:{resourceId:resource.id,scheduleId:schedule.id,...(resource.aircraftId?windows.aircraft:resource.gateId?windows.gate:windows.runway)}});
      await tx.flightStatusHistory.create({data:{scheduleId:schedule.id,status:'SCHEDULED',actorId,reason:'Manual schedule; conflict checks passed'}});
      await tx.auditLog.create({data:{actorId,action:edit?'Schedule rescheduled':'Schedule created',entityType:'FlightSchedule',entityId:schedule.id,metadata:{flightNumber:flight.number}}});
      return schedule;
    },{timeout:15000,isolationLevel:Prisma.TransactionIsolationLevel.ReadCommitted});
  },
  async status(id:string,status:FlightStatus,version:number,reason:string,actorId:string) {
    return db.$transaction(async tx=>{
      const current = await tx.flightSchedule.findUniqueOrThrow({where:{id},include:{flightAllocation_schedule:{where:{active:true}}}});
      assertTransition(current.status,status,current.flightAllocation_schedule.length>0);
      const updated = await tx.flightSchedule.updateMany({where:{id,version},data:{status,version:{increment:1}}});
      if(updated.count!==1) throw new AppError(409,'This flight was updated elsewhere. Refresh and try again.');
      await tx.flightStatusHistory.create({data:{scheduleId:id,status,reason,actorId}});
      if(['ARRIVED','CANCELLED'].includes(status)) await tx.resourceReservation.updateMany({where:{scheduleId:id,releasedAt:null},data:{releasedAt:new Date()}});
      await tx.auditLog.create({data:{actorId,action:`Flight ${status.toLowerCase()}`,entityType:'FlightSchedule',entityId:id,metadata:{reason,previous:current.status}}});
      await tx.notification.create({data:{userId:actorId,kind:'FLIGHT_STATUS',message:`Flight status changed to ${status.toLowerCase()}: ${reason}`}});
      return {id,status};
    });
  }
};
