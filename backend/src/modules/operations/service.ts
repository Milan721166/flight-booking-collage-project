import { operationsRepository } from './repository.js';
type Schedules = Awaited<ReturnType<typeof operationsRepository.schedules>>;
export function flightDTO(row:Schedules[number]) {
  const allocation = row.flightAllocation_schedule[0];
  return {id:row.id,number:`${row.flight.airline.code} ${row.flight.number}`,airline:row.flight.airline.name,airlineCode:row.flight.airline.code,origin:row.flight.origin.iata,originName:row.flight.origin.name,destination:row.flight.destination.iata,destinationName:row.flight.destination.name,departure:row.scheduledDeparture,arrival:row.scheduledArrival,estimatedDeparture:row.estimatedDeparture,status:row.status,gate:allocation?.gate.code ?? null,terminal:allocation?.gate.terminal.code ?? null,runway:allocation?.runway.code ?? null,aircraft:allocation?.aircraft.registration ?? null,model:allocation?.aircraft.type.model ?? null,international:row.flight.international,bookings:row._count.booking_schedule,version:row.version};
}
export const operationsService = {
  async snapshot() {
    const [schedules,airports,gates,runways,fleet,activity,bookings,maintenance] = await Promise.all([operationsRepository.schedules(),operationsRepository.airports(),operationsRepository.gates(),operationsRepository.runways(),operationsRepository.fleet(),operationsRepository.activity(),operationsRepository.bookings(),operationsRepository.maintenance()]);
    const flights = schedules.map(flightDTO);
    const active = flights.filter(f=>!['ARRIVED','CANCELLED'].includes(f.status));
    const completed = flights.filter(f=>f.status==='ARRIVED');
    const onTime = completed.filter(f=>!f.estimatedDeparture || new Date(f.estimatedDeparture).getTime() <= new Date(f.departure).getTime()+15*60000);
    const movements = Array.from({length:12},(_,i)=>({hour:`${String(i*2).padStart(2,'0')}:00`,departures:flights.filter(f=>Math.floor(new Date(f.departure).getUTCHours()/2)===i).length,arrivals:flights.filter(f=>Math.floor(new Date(f.arrival).getUTCHours()/2)===i).length}));
    return {flights,airports,gates,runways,fleet,activity,maintenance,movements,metrics:{total:flights.length,active:active.length,arrivals:completed.length,departures:flights.filter(f=>f.status==='DEPARTED').length,delayed:flights.filter(f=>f.status==='DELAYED').length,cancelled:flights.filter(f=>f.status==='CANCELLED').length,bookings,onTime:completed.length?Math.round(onTime.length/completed.length*100):null,availableGates:gates.filter(g=>g.status==='AVAILABLE').length,totalGates:gates.length,maintenance:maintenance.filter(m=>m.status==='APPROVED').length},airlinePerformance:[...new Set(flights.map(f=>f.airline))].map(name=>({name,flights:flights.filter(f=>f.airline===name).length,delayed:flights.filter(f=>f.airline===name && f.status==='DELAYED').length})),simulation:true};
  },
  async flights(search:string,status:string,page:number,pageSize:number) {
    const rows = (await operationsRepository.schedules()).map(flightDTO).filter(f=>(!status||f.status===status)&&`${f.number} ${f.origin} ${f.destination} ${f.airline}`.toLowerCase().includes(search.toLowerCase()));
    return {items:rows.slice((page-1)*pageSize,page*pageSize),total:rows.length,page,pageSize};
  },
  async catalog() { const [routes,aircraft,gates,runways] = await Promise.all([operationsRepository.routes(),operationsRepository.fleet(),operationsRepository.gates(),operationsRepository.runways()]); return {routes,aircraft,gates,runways}; }
};
