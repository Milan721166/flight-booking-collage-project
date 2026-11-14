import { getSite } from '../admin/content.js';
import { randomBytes, randomInt } from 'node:crypto';
import { hash } from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { Prisma } from '@prisma/client';
import { env } from '../../config/env.js';
import { AppError } from '../../core/errors.js';
import { db } from '../../database/client.js';
import { bookingInclude, publicBookingRepository as repository, publicScheduleInclude } from './public-repository.js';

type Schedule = Prisma.FlightScheduleGetPayload<{ include: typeof publicScheduleInclude }>;
type Booking = Prisma.BookingGetPayload<{ include: typeof bookingInclude }>;
export type GuestBookingInput = { scheduleId: string; seatId: string; name: string; email: string; nationality: string };
const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const newPnr = () => Array.from({ length: 6 }, () => alphabet[randomInt(alphabet.length)]).join('');

function flightDTO(schedule: Schedule) {
  const allocation = schedule.flightAllocation_schedule[0];
  return { id: schedule.id, number: `${schedule.flight.airline.code} ${schedule.flight.number}`, airline: schedule.flight.airline.name, airlineCode: schedule.flight.airline.code, logoUrl:schedule.flight.airline.logoUrl, origin: schedule.flight.origin.iata, originName: schedule.flight.origin.name, destination: schedule.flight.destination.iata, destinationName: schedule.flight.destination.name, departure: schedule.scheduledDeparture, arrival: schedule.scheduledArrival, estimatedDeparture: schedule.estimatedDeparture, status: schedule.status, aircraft: allocation?.aircraft.type.model ?? null, aircraftId: allocation?.aircraftId ?? null, gate: allocation?.gate.code ?? null, terminal: allocation?.gate.terminal.code ?? null, reservedSeats: schedule._count.seatAssignment_schedule };
}
function bookingDTO(booking: Booking) {
  const guest = booking.bookingPassenger_booking[0];
  return { pnr: booking.pnr, status: booking.status, createdAt: booking.createdAt, flight: flightDTO(booking.schedule), passenger: { name: guest.passenger.name, email: guest.passenger.email, nationality: guest.passenger.nationality }, seat: guest.seatAssignment_bookingPassenger?.seat.number ?? null, simulation: true };
}
async function clock() {
  const settings = await repository.settings();
  const value = settings?.value;
  if (value && typeof value === 'object' && !Array.isArray(value) && value.enabled === true && typeof value.clock === 'string') {
    const date = new Date(value.clock);
    if (Number.isFinite(+date)) return date;
  }
  return new Date();
}
function assertBookable(schedule: Schedule | null, now: Date): asserts schedule is Schedule {
  if (!schedule) throw new AppError(404, 'Flight not found.');
  if (!['SCHEDULED', 'DELAYED'].includes(schedule.status) || +(schedule.estimatedDeparture ?? schedule.scheduledDeparture) <= +now) throw new AppError(409, 'This flight is no longer accepting reservations.');
  if (schedule.flightAllocation_schedule.length !== 1 || schedule.flightAllocation_schedule[0].aircraft.status !== 'AVAILABLE') throw new AppError(409, 'Aircraft is not available for public booking.');
}
function verifyBookingToken(token: string, pnr: string) {
  try {
    const claim = jwt.verify(token, env.secret, { issuer: 'aerocore', audience: 'aerocore-booking' });
    if (typeof claim === 'string' || !claim.sub || claim.pnr !== pnr || claim.scope !== 'booking.manage') throw new Error();
    return claim.sub;
  } catch { throw new AppError(401, 'Use the private reservation link from your booking confirmation.'); }
}

export const publicBookingService = {
  async search(filters: { origin?: string; destination?: string; date?: string }) {
    const [airports, schedules, now] = await Promise.all([repository.airports(), repository.schedules(), clock()]);
    const candidates = schedules.filter(s => ['SCHEDULED', 'DELAYED'].includes(s.status) && +(s.estimatedDeparture ?? s.scheduledDeparture) > +now && s.flightAllocation_schedule.length === 1 && s.flightAllocation_schedule[0].aircraft.status === 'AVAILABLE');
    const aircraftIds = [...new Set(candidates.map(s => s.flightAllocation_schedule[0].aircraftId))];
    const inventory = await db.seat.groupBy({ by: ['aircraftId'], where: { aircraftId: { in: aircraftIds } }, _count: { id: true } });
    const flights = candidates.filter(s => (!filters.origin || s.flight.origin.iata === filters.origin) && (!filters.destination || s.flight.destination.iata === filters.destination) && (!filters.date || s.scheduledDeparture.toISOString().startsWith(filters.date))).map(s => ({ ...flightDTO(s), availableSeats: Math.max(0, (inventory.find(v => v.aircraftId === s.flightAllocation_schedule[0].aircraftId)?._count.id ?? 0) - s._count.seatAssignment_schedule) }));
    return { airports, flights, simulation: true, simulationTime: now, dates: [...new Set(candidates.map(s => s.scheduledDeparture.toISOString().slice(0, 10)))] };
  },
  async seats(id: string) {
    const schedule = await repository.schedule(id);
    assertBookable(schedule, await clock());
    const seats = await repository.seats(schedule.flightAllocation_schedule[0].aircraftId, id);
    seats.sort((a, b) => Number.parseInt(a.number) - Number.parseInt(b.number) || a.number.localeCompare(b.number));
    return { flight: flightDTO(schedule), seats: seats.map(s => ({ id: s.id, number: s.number, cabin: s.cabin, available: s.seatAssignment_seat.length === 0 })), columns: [...new Set(seats.map(s=>s.number.replace(/^[0-9]+/,'')))].sort() };
  },
  async create(input: GuestBookingInput, adminId?: string) {
    const now = await clock();
    const site=await getSite();
    if(!site.nationalities.some(n=>n.code===input.nationality))throw new AppError(422,'Choose an available nationality.');
    for (let attempt = 0; attempt < 3; attempt++) {
      try {
        const result = await db.$transaction(async tx => {
          await tx.$queryRaw(Prisma.sql`SELECT id FROM flight_schedules WHERE id = ${input.scheduleId} FOR UPDATE`);
          const schedule = await tx.flightSchedule.findUnique({ where: { id: input.scheduleId }, include: publicScheduleInclude });
          assertBookable(schedule, now);
          const seat = await tx.seat.findUnique({ where: { id: input.seatId } });
          if (!seat || seat.aircraftId !== schedule.flightAllocation_schedule[0].aircraftId) throw new AppError(422, 'Choose a seat on the selected aircraft.');
          if (await tx.seatAssignment.findUnique({ where: { scheduleId_seatId: { scheduleId: schedule.id, seatId: seat.id } } })) throw new AppError(409, 'That seat has just been reserved. Please choose another seat.');
          let actor = await tx.user.findUnique({ where: adminId ? { id: adminId } : { email: 'public-bookings@aerocore.local' } });
          if(!actor&&!adminId){
            actor=await tx.user.upsert({where:{email:'public-bookings@aerocore.local'},update:{},create:{email:'public-bookings@aerocore.local',displayName:'Public booking service',passwordHash:await hash(randomBytes(48).toString('hex'),12)}});
          }
          if (!actor) throw new AppError(503, 'Public reservations have not been configured yet.');
          const email = input.email.toLowerCase();
          const existing = await tx.passenger.findUnique({ where: { email } });
          if (existing && (existing.userId || existing.deletedAt || existing.name.toLowerCase() !== input.name.toLowerCase() || existing.nationality !== input.nationality)) throw new AppError(409, 'These contact details cannot be used for a guest reservation. Use a different demo email.');
          const passenger = existing ?? await tx.passenger.create({ data: { name: input.name, email, nationality: input.nationality } });
          const booking = await tx.booking.create({ data: { pnr: newPnr(), scheduleId: schedule.id, createdById: actor.id } });
          const link = await tx.bookingPassenger.create({ data: { bookingId: booking.id, passengerId: passenger.id } });
          await tx.seatAssignment.create({ data: { scheduleId: schedule.id, seatId: seat.id, bookingPassengerId: link.id } });
          await tx.auditLog.create({ data: { actorId: actor.id, action: adminId ? 'Reservation created by admin' : 'Public reservation confirmed', entityType: 'Booking', entityId: booking.id, metadata: { channel: adminId ? 'admin' : 'public', scheduleId: schedule.id } } });
          return tx.booking.findUniqueOrThrow({ where: { id: booking.id }, include: bookingInclude });
        }, { timeout: 15000, isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted });
        return { booking: bookingDTO(result), accessToken: jwt.sign({ sub: result.id, pnr: result.pnr, scope: 'booking.manage' }, env.secret, { expiresIn: '7d', issuer: 'aerocore', audience: 'aerocore-booking' }) };
      } catch (error) {
        if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002' && attempt < 2) continue;
        throw error;
      }
    }
    throw new AppError(409, 'Unable to reserve this seat. Please try again.');
  },
  async retrieve(pnr: string, token: string) {
    const booking = await repository.booking(verifyBookingToken(token, pnr));
    if (!booking || booking.pnr !== pnr) throw new AppError(404, 'Reservation not found.');
    return bookingDTO(booking);
  },
  async cancel(pnr: string, token: string) {
    const id = verifyBookingToken(token, pnr);
    return db.$transaction(async tx => {
      const first = await tx.booking.findUniqueOrThrow({ where: { id } });
      await tx.$queryRaw(Prisma.sql`SELECT id FROM flight_schedules WHERE id = ${first.scheduleId} FOR UPDATE`);
      const booking = await tx.booking.findUniqueOrThrow({ where: { id }, include: bookingInclude });
      if (booking.status === 'CANCELLED') return bookingDTO(booking);
      if (['DEPARTED', 'ARRIVED'].includes(booking.schedule.status)) throw new AppError(409, 'This flight has departed. The reservation can no longer be cancelled.');
      const links = booking.bookingPassenger_booking.map(p => p.id);
      if (await tx.checkIn.count({ where: { bookingPassengerId: { in: links } } })) throw new AppError(409, 'Checked-in reservations must be handled by airport staff.');
      await tx.seatAssignment.deleteMany({ where: { bookingPassengerId: { in: links } } });
      await tx.booking.update({ where: { id }, data: { status: 'CANCELLED', cancelledAt: new Date() } });
      await tx.auditLog.create({ data: { actorId: booking.createdById, action: 'Public reservation cancelled', entityType: 'Booking', entityId: id, metadata: { channel: 'public' } } });
      return bookingDTO(await tx.booking.findUniqueOrThrow({ where: { id }, include: bookingInclude }));
    }, { isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted });
  },
};
