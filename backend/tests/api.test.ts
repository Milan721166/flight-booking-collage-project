import { beforeAll,afterAll,describe,it,expect } from 'vitest';
import request from 'supertest';
import { createApp } from '../src/app.js';
import { db } from '../src/database/client.js';
const app=createApp();let token='';
afterAll(()=>db.$disconnect());
describe('Operations API',()=>{
  beforeAll(async()=>{const result=await request(app).post('/api/v1/auth/login').send({email:'admin@aerocore.local',password:process.env.DEMO_PASSWORD});expect(result.status).toBe(200);token=result.body.data.accessToken;});
  it('requires authentication for operational data',async()=>{
    expect((await request(app).get('/api/v1/operations')).status).toBe(401);
  });
  it('enforces backend role permissions',async()=>{
    const login=await request(app).post('/api/v1/auth/login').send({email:'staff0@aerocore.local',password:process.env.DEMO_PASSWORD});
    expect(login.status).toBe(200);
    const response=await request(app).get('/api/v1/operations').auth(login.body.data.accessToken,{type:'bearer'});expect(response.status).toBe(403);
  });
  it('rejects invalid credentials',async()=>{
    const response=await request(app).post('/api/v1/auth/login').send({email:'admin@aerocore.local',password:'incorrect'});expect(response.status).toBe(401);
  });
  it('returns persisted flights with search, filters and pagination',async()=>{
    const response=await request(app).get('/api/v1/flights?search=DEL&pageSize=1').auth(token,{type:'bearer'});
    expect(response.status).toBe(200);expect(response.body.data.items).toHaveLength(1);expect(response.body.data.total).toBeGreaterThan(0);
  });
  it('rejects bad scheduling DTOs before touching reservations',async()=>{
    const response=await request(app).post('/api/v1/scheduling').auth(token,{type:'bearer'}).send({flightId:'bad'});expect(response.status).toBe(422);
  });
  it('rejects an allocation overlapping a persisted reservation',async()=>{
    const schedule=await db.flightSchedule.findFirstOrThrow({where:{flightAllocation_schedule:{some:{active:true}}},include:{flightAllocation_schedule:{where:{active:true}}}});
    const allocation=schedule.flightAllocation_schedule[0];
    const response=await request(app).post('/api/v1/scheduling').auth(token,{type:'bearer'}).send({flightId:schedule.flightId,aircraftId:allocation.aircraftId,gateId:allocation.gateId,runwayId:allocation.runwayId,departure:schedule.scheduledDeparture.toISOString(),arrival:schedule.scheduledArrival.toISOString()});
    expect(response.status).toBe(409);expect(response.body.error.message).toContain('conflict');
  });
  it('rejects stale status updates and illegal transitions',async()=>{
    const schedule=await db.flightSchedule.findFirstOrThrow({where:{status:'SCHEDULED',flightAllocation_schedule:{some:{active:true}}}});
    const illegal=await request(app).patch(`/api/v1/flights/${schedule.id}/status`).auth(token,{type:'bearer'}).send({status:'ARRIVED',version:schedule.version,reason:'Test invalid transition'});
    expect(illegal.status).toBe(409);
    const stale=await request(app).patch(`/api/v1/flights/${schedule.id}/status`).auth(token,{type:'bearer'}).send({status:'BOARDING',version:schedule.version+1,reason:'Test concurrent update'});
    expect(stale.status).toBe(409);
  });
  it('commits only one winner for concurrent resource reservations',async()=>{
    const existing=await db.flightAllocation.findFirstOrThrow({include:{schedule:true}});
    const payload={flightId:existing.schedule.flightId,aircraftId:existing.aircraftId,gateId:existing.gateId,runwayId:existing.runwayId,departure:'2026-11-15T08:00:00.000Z',arrival:'2026-11-15T10:00:00.000Z'};
    let createdId:string|undefined;
    try {
      const competing={...payload,departure:'2026-11-15T08:05:00.000Z',arrival:'2026-11-15T10:05:00.000Z'};
      const responses=await Promise.all([request(app).post('/api/v1/scheduling').auth(token,{type:'bearer'}).send(payload),request(app).post('/api/v1/scheduling').auth(token,{type:'bearer'}).send(competing)]);
      createdId=responses.find(r=>r.status===201)?.body.data.id;
      expect(responses.map(r=>r.status).sort()).toEqual([201,409]);
      expect(responses.find(r=>r.status===409)?.body.error.message).toContain('conflict');
      expect(await db.resourceReservation.count({where:{scheduleId:createdId}})).toBe(3);
    } finally {
      if(createdId) await db.$transaction(async tx=>{
        await tx.resourceReservation.deleteMany({where:{scheduleId:createdId}});
        await tx.flightAllocation.deleteMany({where:{scheduleId:createdId}});
        await tx.flightStatusHistory.deleteMany({where:{scheduleId:createdId}});
        await tx.auditLog.deleteMany({where:{entityId:createdId}});
        await tx.flightSchedule.delete({where:{id:createdId}});
      });
    }
  });
  it('limits public display fields and blocks untrusted origins',async()=>{
    const response=await request(app).get('/api/v1/board');expect(response.status).toBe(200);expect(response.body.data[0]).not.toHaveProperty('aircraft');expect(response.body.data[0]).not.toHaveProperty('bookings');
    const forbidden=await request(app).post('/api/v1/auth/demo').set('Origin','https://untrusted.example');expect(forbidden.status).toBe(403);
  });
});
