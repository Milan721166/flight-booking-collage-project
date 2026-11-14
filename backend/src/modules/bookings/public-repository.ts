import { Prisma } from '@prisma/client';
import { db } from '../../database/client.js';

export const publicScheduleInclude = {
  flight: { include: { airline: true, origin: true, destination: true } },
  flightAllocation_schedule: { where: { active: true }, include: { aircraft: { include: { type: true } }, gate: { include: { terminal: true } } } },
  _count: { select: { seatAssignment_schedule: true } },
} satisfies Prisma.FlightScheduleInclude;
export const bookingInclude = {
  schedule: { include: publicScheduleInclude },
  bookingPassenger_booking: { include: { passenger: true, seatAssignment_bookingPassenger: { include: { seat: true } } } },
} satisfies Prisma.BookingInclude;

export const publicBookingRepository = {
  airports: () => db.airport.findMany({ select: { id: true, iata: true, name: true, country: true }, orderBy: { iata: 'asc' } }),
  settings: () => db.systemSetting.findUnique({ where: { key: 'simulation' } }),
  schedules: () => db.flightSchedule.findMany({ include: publicScheduleInclude, orderBy: { scheduledDeparture: 'asc' } }),
  schedule: (id: string) => db.flightSchedule.findUnique({ where: { id }, include: publicScheduleInclude }),
  seats: (aircraftId: string, scheduleId: string) => db.seat.findMany({ where: { aircraftId }, include: { seatAssignment_seat: { where: { scheduleId }, select: { id: true } } } }),
  booking: (id: string) => db.booking.findUnique({ where: { id }, include: bookingInclude }),
  transaction: db.$transaction.bind(db),
};
