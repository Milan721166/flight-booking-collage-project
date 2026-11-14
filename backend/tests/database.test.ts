import 'dotenv/config';
import { PrismaClient } from '@prisma/client';
import { afterAll, describe, expect, it } from 'vitest';

const url = process.env.TEST_DATABASE_URL;
const db = new PrismaClient({datasourceUrl:url ?? process.env.DATABASE_URL});
afterAll(()=>db.$disconnect());
describe.skipIf(!url)('MySQL relational foundation (migrate test database first)',()=>{
  it('enforces unique airport codes and rolls back a failed transaction',async()=>{
    const code = 'TST';
    await expect(db.$transaction(async tx=>{
      const airport = {iata:code,icao:'XTST',name:'Integration test',timezone:'UTC',latitude:0,longitude:0,country:'Simulation'};
      await tx.airport.create({data:airport});
      await tx.airport.create({data:airport});
    })).rejects.toMatchObject({code:'P2002'});
    expect(await db.airport.count({where:{iata:code}})).toBe(0);
  });
  it('rejects orphan foreign keys',async()=>{
    await expect(db.terminal.create({data:{airportId:'00000000-0000-0000-0000-000000000000',code:'TEST',capacity:10}})).rejects.toMatchObject({code:'P2003'});
  });
  it('rejects a resource with no physical target',async()=>{
    await expect(db.reservableResource.create({data:{}})).rejects.toThrow();
  });
  it('rejects negative duration reservations and preserves a valid reservation',async()=>{
    const aircraft = await db.aircraft.findFirstOrThrow();
    const resource = await db.reservableResource.findUniqueOrThrow({where:{aircraftId:aircraft.id}});
    const schedule = await db.flightSchedule.findFirstOrThrow();
    const before = await db.resourceReservation.count();
    await expect(db.resourceReservation.create({data:{resourceId:resource.id,scheduleId:schedule.id,startsAt:new Date('2026-01-02Z'),endsAt:new Date('2026-01-01Z')}})).rejects.toThrow();
    expect(await db.resourceReservation.count()).toBe(before);
  });
  it('rejects reservations without an owner',async()=>{
    const resource = await db.reservableResource.findFirstOrThrow();
    await expect(db.resourceReservation.create({data:{resourceId:resource.id,startsAt:new Date('2026-01-01Z'),endsAt:new Date('2026-01-02Z')}})).rejects.toThrow();
  });
  it('enforces one seat per schedule and restrictive parent deletion',async()=>{
    const assignment = await db.seatAssignment.findFirstOrThrow();
    await expect(db.seatAssignment.create({data:{scheduleId:assignment.scheduleId,seatId:assignment.seatId,bookingPassengerId:assignment.bookingPassengerId}})).rejects.toMatchObject({code:'P2002'});
    const airport = await db.airport.findFirstOrThrow({where:{iata:'DEL'}});
    await expect(db.airport.delete({where:{id:airport.id}})).rejects.toMatchObject({code:'P2003'});
  });
  it('seeds all roles, fictional journeys and hashed passwords',async()=>{
    expect(await db.role.count()).toBe(15);
    expect(await db.flightSchedule.count()).toBe(3);
    expect(await db.booking.count()).toBe(3);
    expect(await db.baggage.count()).toBe(3);
    const user = await db.user.findUniqueOrThrow({where:{email:'admin@aerocore.local'}});
    expect(user.passwordHash).toMatch(/^\$2[aby]\$12\$/);
    expect(user.passwordHash).not.toBe(process.env.DEMO_PASSWORD);
  });
});
