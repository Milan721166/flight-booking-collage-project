import { useMutation,useQuery,useQueryClient } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { ShieldCheck } from 'lucide-react';
import { api } from '../services/api';
import type { Catalog } from '../types';
import { Modal,Busy } from './ui';
const schema=z.object({flightId:z.string().min(1,'Choose a route'),aircraftId:z.string().min(1,'Choose an aircraft'),gateId:z.string().min(1,'Choose a gate'),runwayId:z.string().min(1,'Choose a runway'),departure:z.string().min(1,'Enter departure time'),arrival:z.string().min(1,'Enter arrival time')}).refine(v=>new Date(v.arrival)>new Date(v.departure),{message:'Arrival must follow departure',path:['arrival']});
type Values=z.infer<typeof schema>;
export function ScheduleModal({onClose,notify}:{onClose:()=>void;notify:(message:string)=>void}) {
  const query=useQuery({queryKey:['catalog'],queryFn:()=>api<Catalog>('/scheduling/catalog')});
  const client=useQueryClient();
  const {register,watch,handleSubmit,formState:{errors}}=useForm<Values>({resolver:zodResolver(schema)});
  const selected=query.data?.routes.find(r=>r.id===watch('flightId'));
  const mutation=useMutation({mutationFn:(values:Values)=>api('/scheduling',{method:'POST',body:JSON.stringify({...values,departure:new Date(values.departure+'Z').toISOString(),arrival:new Date(values.arrival+'Z').toISOString()})}),onSuccess:()=>{client.invalidateQueries({queryKey:['operations']});notify('Flight scheduled. All resource checks passed.');onClose();}});
  return <Modal title="Schedule a flight" subtitle="Create a departure with conflict-checked resource allocations." onClose={onClose}>
    {query.isPending?<p className="form-message">Loading available resources…</p>:query.error?<p className="form-error">{query.error.message}</p>:<form onSubmit={handleSubmit(values=>mutation.mutate(values))} className="schedule-form">
      <label>Flight route<select {...register('flightId')}><option value="">Select operating route</option>{query.data?.routes.map(r=><option key={r.id} value={r.id}>{r.airline.code} {r.number} · {r.origin.iata} → {r.destination.iata}</option>)}</select><small>{errors.flightId?.message}</small></label>
      <label>Aircraft<select {...register('aircraftId')}><option value="">Select aircraft</option>{query.data?.aircraft.filter(a=>!selected||a.airline.code===selected.airline.code).map(a=><option key={a.id} value={a.id}>{a.registration} · {a.type.model} · {a.status.toLowerCase()}</option>)}</select><small>{errors.aircraftId?.message}</small></label>
      <div className="form-grid"><label>Departure (UTC)<input type="datetime-local" {...register('departure')}/><small>{errors.departure?.message}</small></label><label>Arrival (UTC)<input type="datetime-local" {...register('arrival')}/><small>{errors.arrival?.message}</small></label></div>
      <div className="form-grid"><label>Departure gate<select {...register('gateId')}><option value="">Select gate</option>{query.data?.gates.filter(g=>!selected||g.terminal.airport.id===selected.origin.id).map(g=><option key={g.id} value={g.id}>{g.terminal.airport.iata} · {g.code} · Cat {g.category}</option>)}</select><small>{errors.gateId?.message}</small></label><label>Runway<select {...register('runwayId')}><option value="">Select runway</option>{query.data?.runways.filter(r=>!selected||r.airport.id===selected.origin.id).map(r=><option key={r.id} value={r.id}>{r.airport.iata} · {r.code}</option>)}</select><small>{errors.runwayId?.message}</small></label></div>
      <div className="validation-note"><ShieldCheck size={20}/><span>Checks aircraft compatibility, airline ownership, maintenance, gate and runway availability, and turnaround buffers.</span></div>
      {mutation.error&&<p role="alert" className="form-error">{mutation.error.message}</p>}
      <div className="modal-actions"><button type="button" className="secondary" onClick={onClose}>Cancel</button><button className="primary" disabled={mutation.isPending}><Busy busy={mutation.isPending}>Confirm schedule</Busy></button></div>
    </form>}
  </Modal>;
}
