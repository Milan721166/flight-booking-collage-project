import type { Snapshot,Flight,Status } from '../types';
export function selectSnapshot(data:Snapshot,airport:string,day:string):Snapshot {
  const flights=data.flights.filter(f=>(!airport||f.origin===airport||f.destination===airport)&&(!day||f.departure.startsWith(day)));
  const done=flights.filter(f=>f.status==='ARRIVED');
  return {...data,flights,gates:data.gates.filter(g=>!airport||g.terminal.airport.iata===airport),runways:data.runways.filter(r=>!airport||r.airport.iata===airport),metrics:{...data.metrics,total:flights.length,active:flights.filter(f=>!['ARRIVED','CANCELLED'].includes(f.status)).length,arrivals:done.length,departures:flights.filter(f=>f.status==='DEPARTED').length,delayed:flights.filter(f=>f.status==='DELAYED').length,cancelled:flights.filter(f=>f.status==='CANCELLED').length,onTime:done.length?Math.round(done.filter(f=>!f.estimatedDeparture||+new Date(f.estimatedDeparture)<=+new Date(f.departure)+15*60000).length/done.length*100):null},movements:Array.from({length:12},(_,i)=>({hour:`${String(i*2).padStart(2,'0')}:00`,departures:flights.filter(f=>Math.floor(new Date(f.departure).getUTCHours()/2)===i).length,arrivals:flights.filter(f=>Math.floor(new Date(f.arrival).getUTCHours()/2)===i).length})),airlinePerformance:[...new Set(flights.map(f=>f.airline))].map(name=>({name,flights:flights.filter(f=>f.airline===name).length,delayed:flights.filter(f=>f.airline===name&&f.status==='DELAYED').length}))};
}
export const nextStatuses:Record<Status,Status[]>={SCHEDULED:['BOARDING','DELAYED','CANCELLED'],BOARDING:['DEPARTED','DELAYED','CANCELLED'],DEPARTED:['ARRIVED'],ARRIVED:[],DELAYED:['BOARDING','CANCELLED'],CANCELLED:[]};
export function filterFlights(flights:Flight[],search:string,status:string) {return flights.filter(f=>(!status||f.status===status)&&`${f.number} ${f.airline} ${f.origin} ${f.destination}`.toLowerCase().includes(search.toLowerCase()));}
export function downloadCSV(flights:Flight[]) {
  const escape=(value:unknown)=>{const s=String(value??'');return `"${(/^[=+\-@\t\r]/.test(s)?"'":"")+s.replaceAll('"','""')}"`;};
  const rows=[['Flight','Airline','Origin','Destination','Departure UTC','Arrival UTC','Status','Terminal','Gate','Aircraft'],...flights.map(f=>[f.number,f.airline,f.origin,f.destination,f.departure,f.arrival,f.status,f.terminal,f.gate,f.aircraft])];
  const url=URL.createObjectURL(new Blob(['\uFEFF'+rows.map(row=>row.map(escape).join(',')).join('\r\n')],{type:'text/csv;charset=utf-8'}));
  const a=document.createElement('a');a.href=url;a.download='aerocore-flight-operations.csv';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
}
