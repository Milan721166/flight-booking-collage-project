import { Prisma } from '@prisma/client';
import { db } from '../../database/client.js';
export const scheduleInclude = {flight:{include:{airline:true,origin:true,destination:true}},flightAllocation_schedule:{where:{active:true},include:{aircraft:{include:{type:true}},gate:{include:{terminal:true}},runway:true}},_count:{select:{booking_schedule:true}}} satisfies Prisma.FlightScheduleInclude;
export const operationsRepository = {
  schedules:()=>db.flightSchedule.findMany({include:scheduleInclude,orderBy:{scheduledDeparture:'asc'}}),
  airports:()=>db.airport.findMany({orderBy:{iata:'asc'}}),
  gates:()=>db.gate.findMany({include:{terminal:{include:{airport:true}},reservableResource_gate:{include:{resourceReservation_resource:{where:{releasedAt:null},orderBy:{startsAt:'asc'}}}}},orderBy:{code:'asc'}}),
  runways:()=>db.runway.findMany({include:{airport:true,reservableResource_runway:{include:{resourceReservation_resource:{where:{releasedAt:null}}}}}}),
  fleet:()=>db.aircraft.findMany({include:{airline:true,type:true},orderBy:{registration:'asc'}}),
  routes:()=>db.flight.findMany({include:{airline:true,origin:true,destination:true},orderBy:{number:'asc'}}),
  activity:()=>db.auditLog.findMany({take:8,orderBy:{createdAt:'desc'},select:{id:true,action:true,entityType:true,createdAt:true,metadata:true}}),
  bookings:()=>db.booking.count({where:{status:'CONFIRMED'}}),
  maintenance:()=>db.maintenanceSchedule.findMany({include:{resource:{include:{aircraft:true,gate:true,runway:true}}},orderBy:{startsAt:'asc'}}),
};
