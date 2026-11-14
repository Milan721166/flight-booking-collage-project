import { FlightStatus } from '@prisma/client';
import { AppError } from '../../core/errors.js';
const transitions:Record<FlightStatus,FlightStatus[]> = {SCHEDULED:['BOARDING','DELAYED','CANCELLED'],DELAYED:['BOARDING','CANCELLED'],BOARDING:['DEPARTED','DELAYED','CANCELLED'],DEPARTED:['ARRIVED'],ARRIVED:[],CANCELLED:[]};
export function assertTransition(from:FlightStatus,to:FlightStatus,allocated:boolean) {
  if(!transitions[from].includes(to)) throw new AppError(409,`Cannot change ${from.toLowerCase()} to ${to.toLowerCase()}.`);
  if(['BOARDING','DEPARTED'].includes(to)&&!allocated) throw new AppError(409,'Allocate compatible resources before boarding or departure.');
}
export function reservationWindows(departure:Date,arrival:Date) {
  return {aircraft:{startsAt:new Date(+departure-45*60000),endsAt:new Date(+arrival+45*60000)},gate:{startsAt:new Date(+departure-45*60000),endsAt:new Date(+departure+10*60000)},runway:{startsAt:new Date(+departure-3*60000),endsAt:new Date(+departure+3*60000)}};
}
export function overlaps(a:{startsAt:Date;endsAt:Date},b:{startsAt:Date;endsAt:Date}) { return a.startsAt < b.endsAt && a.endsAt > b.startsAt; }
