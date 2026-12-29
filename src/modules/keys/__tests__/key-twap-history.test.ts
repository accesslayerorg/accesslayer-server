const redisStore = new Map<string, string>();

jest.mock('../../../utils/redis.utils', () => ({
   cacheGetJson: jest.fn(async (key: string) => {
      const value = redisStore.get(key);
      return value ? JSON.parse(value) : null;
   }),
   cacheSetJson: jest.fn(async (key: string, value: unknown, ttl: number) => {
      redisStore.set(key, JSON.stringify(value));
      (redisStore as unknown as Map<string, unknown>).set(`${key}:ttl`, ttl);
   }),
   cacheInvalidate: jest.fn(async (...patterns: string[]) => {
      for (const pattern of patterns) {
         if (pattern.includes('*')) {
            const prefix = pattern.replace('*', '');
            for (const key of Array.from(redisStore.keys())) {
               if (key.startsWith(prefix)) redisStore.delete(key);
            }
         } else {
            redisStore.delete(pattern);
         }
      }
   }),
}));

jest.mock('../../../utils/prisma.utils', () => ({
   prisma: {
      creatorProfile: { findFirst: jest.fn(), findUnique: jest.fn() },
      creatorPriceHistory: { findFirst: jest.fn(), findMany: jest.fn() },
      creatorPriceSnapshot: { findUnique: jest.fn() },
      keyPriceSnapshot: { findFirst: jest.fn(), findMany: jest.fn() },
   },
}));

jest.mock('../../../utils/logger.utils', () => ({
   logger: {
      info: jest.fn(),
      warn: jest.fn(),
      error: jest.fn(),
      debug: jest.fn(),
   },
}));

import request from 'supertest';
import express from 'express';
import keysRouter from '../keys.routes';
import { prisma } from '../../../utils/prisma.utils';
import { cacheSetJson } from '../../../utils/redis.utils';

const app = express();
app.use(express.json());
app.use('/api/v1/keys', keysRouter);
const db = prisma as any;

describe('GET /api/v1/keys/:keyId/twap?window_seconds=', () => {
   const now = new Date('2026-12-20T12:00:00.000Z');

   beforeEach(() => {
      redisStore.clear();
      jest.clearAllMocks();
      jest.useFakeTimers().setSystemTime(now);
      db.creatorProfile.findFirst.mockResolvedValue({ id: 'key-1' });
      db.keyPriceSnapshot.findMany.mockResolvedValue([]);
      db.keyPriceSnapshot.findFirst.mockResolvedValue(null);
      db.creatorPriceHistory.findMany.mockResolvedValue([]);
      db.creatorPriceHistory.findFirst.mockResolvedValue(null);
   });

   afterEach(() => jest.useRealTimers());

   it('computes TWAP from snapshots within window_seconds', async () => {
      db.creatorPriceHistory.findMany.mockResolvedValue([
         { price: 100n, recordedAt: new Date('2026-12-20T11:30:00.000Z') },
         { price: 200n, recordedAt: new Date('2026-12-20T11:45:00.000Z') },
      ]);

      const res = await request(app).get(
         '/api/v1/keys/key-1/twap?window_seconds=3600'
      );

      expect(res.status).toBe(200);
      expect(res.body.data).toEqual({
         twap_price: '150',
         snapshot_count: 2,
         window_start: '2026-12-20T11:30:00.000Z',
         window_end: '2026-12-20T12:00:00.000Z',
      });
   });

   it('clamps to full available history when window exceeds history', async () => {
      db.creatorPriceHistory.findMany.mockResolvedValue([
         { price: 100n, recordedAt: new Date('2026-12-20T11:00:00.000Z') },
         { price: 200n, recordedAt: new Date('2026-12-20T11:30:00.000Z') },
      ]);

      const res = await request(app).get(
         '/api/v1/keys/key-1/twap?window_seconds=86400'
      );

      expect(res.status).toBe(200);
      expect(res.body.data.twap_price).toBe('150');
      expect(res.body.data.window_start).toBe('2026-12-20T11:00:00.000Z');
   });

   it('returns 404 for a key with no price snapshot history', async () => {
      const res = await request(app).get(
         '/api/v1/keys/key-1/twap?window_seconds=3600'
      );
      expect(res.status).toBe(404);
   });

   it('caches results for 30s keyed by key id and window seconds', async () => {
      db.creatorPriceHistory.findMany.mockResolvedValue([
         { price: 100n, recordedAt: new Date('2026-12-20T11:45:00.000Z') },
      ]);

      await request(app).get('/api/v1/keys/key-1/twap?window_seconds=3600');
      const second = await request(app).get(
         '/api/v1/keys/key-1/twap?window_seconds=3600'
      );

      expect(second.status).toBe(200);
      expect(db.creatorPriceHistory.findMany).toHaveBeenCalledTimes(1);
      expect(cacheSetJson).toHaveBeenCalledWith(
         'key:twap:key-1:3600',
         expect.objectContaining({ twap_price: '100', snapshot_count: 1 }),
         30
      );
   });
});
