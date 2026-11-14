import { describe,it,expect } from 'vitest';
import { assertTransition,overlaps,reservationWindows } from '../src/modules/scheduling/policy.js';
describe('Scheduling policies',()=>{
  it('requires a valid transition and allocation before boarding',()=>{
    expect(()=>assertTransition('ARRIVED','BOARDING',true)).toThrow();
    expect(()=>assertTransition('SCHEDULED','BOARDING',false)).toThrow();
    expect(()=>assertTransition('BOARDING','DEPARTED',true)).not.toThrow();
  });
  it('reserves aircraft turnaround and gate / runway buffers',()=>{
    const windows=reservationWindows(new Date('2026-11-12T08:00:00Z'),new Date('2026-11-12T10:00:00Z'));
    expect(windows.aircraft.startsAt.toISOString()).toBe('2026-11-12T07:15:00.000Z');
    expect(windows.aircraft.endsAt.toISOString()).toBe('2026-11-12T10:45:00.000Z');
    expect(windows.runway.endsAt.toISOString()).toBe('2026-11-12T08:03:00.000Z');
  });
  it('allows touching intervals and rejects overlaps',()=>{
    const d=(h:number)=>new Date(Date.UTC(2026,10,12,h));
    expect(overlaps({startsAt:d(8),endsAt:d(9)},{startsAt:d(9),endsAt:d(10)})).toBe(false);
    expect(overlaps({startsAt:d(8),endsAt:d(10)},{startsAt:d(9),endsAt:d(11)})).toBe(true);
  });
});
