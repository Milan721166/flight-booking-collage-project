import '../src/config/env.js';
import { randomBytes } from 'node:crypto';
import { hash } from 'bcryptjs';
import { db } from '../src/database/client.js';
if (!['localhost', '127.0.0.1'].includes(new URL(process.env.DATABASE_URL!).hostname)) throw new Error('This seed is restricted to local databases.');
try {
  await db.user.upsert({ where: { email: 'public-bookings@aerocore.local' }, update: {}, create: { email: 'public-bookings@aerocore.local', displayName: 'Public booking service', passwordHash: await hash(randomBytes(48).toString('hex'), 12) } });
  const aircraft = await db.aircraft.findMany({ include: { type: true } });
  for (const plane of aircraft) {
    const columns = plane.type.category >= 'E' ? ['A','B','C','D','E','F','G','H','J','K'] : ['A','B','C','D','E','F'];
    await db.seat.createMany({ data: Array.from({ length: plane.type.seatingCapacity }, (_, i) => ({ aircraftId: plane.id, number: `${Math.floor(i / columns.length) + 1}${columns[i % columns.length]}`, cabin: 'ECONOMY' })), skipDuplicates: true });
  }
  console.log('Public booking actor and simulated seat inventory are ready.');
} finally { await db.$disconnect(); }
