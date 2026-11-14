import { Router } from 'express';
import { rateLimit } from 'express-rate-limit';
import { z } from 'zod';
import { publicBookingService } from './public-service.js';

const filters = z.object({ origin: z.string().regex(/^[A-Z]{3}$/).optional(), destination: z.string().regex(/^[A-Z]{3}$/).optional(), date: z.iso.date().optional() });
const booking = z.object({ scheduleId: z.uuid(), seatId: z.uuid(), name: z.string().trim().min(2).max(100).regex(/^[\p{L}\p{M} .'-]+$/u, 'Use a valid passenger name.'), email: z.email().max(254), nationality: z.string().regex(/^[A-Z]{2}$/, 'Use a two-letter nationality code.') });
const pnr = z.string().regex(/^[A-Z2-9]{6}$/);
export function publicBookingRoutes(onChange: () => void) {
  const router = Router();
  const limit = rateLimit({ windowMs: 60000, limit: 20, standardHeaders: 'draft-8', legacyHeaders: false });
  router.get('/flights', async (req, res) => res.json({ data: await publicBookingService.search(filters.parse(req.query)) }));
  router.get('/flights/:id/seats', async (req, res) => res.json({ data: await publicBookingService.seats(z.uuid().parse(req.params.id)) }));
  router.post('/bookings', limit, async (req, res) => { const result = await publicBookingService.create(booking.parse(req.body)); onChange(); res.status(201).json({ data: result }); });
  router.get('/bookings/:pnr', limit, async (req, res) => res.json({ data: await publicBookingService.retrieve(pnr.parse(req.params.pnr), req.headers.authorization?.replace(/^Bearer /, '') ?? '') }));
  router.post('/bookings/:pnr/cancel', limit, async (req, res) => { const result = await publicBookingService.cancel(pnr.parse(req.params.pnr), req.headers.authorization?.replace(/^Bearer /, '') ?? ''); onChange(); res.json({ data: result }); });
  return router;
}
