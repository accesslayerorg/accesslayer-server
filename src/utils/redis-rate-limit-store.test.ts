import {
   RedisRateLimitStore,
   RateLimitRedisClient,
} from './redis-rate-limit-store';
import type { Options } from 'express-rate-limit';

jest.mock('./logger.utils', () => ({
   logger: { warn: jest.fn(), info: jest.fn(), error: jest.fn() },
}));
jest.mock('./redis.utils', () => ({ getRedisClient: jest.fn(() => null) }));

import { logger } from './logger.utils';

const options = { windowMs: 60_000 } as Options;

/** An in-memory stand-in for the Redis server shared by several "instances". */
class FakeRedisServer {
   readonly data = new Map<string, number>();
   readonly ttl = new Map<string, number>();
   down = false;

   client(): RateLimitRedisClient {
      const guard = () => {
         if (this.down) throw new Error('connection refused');
      };
      return {
         incr: async (key: string) => {
            guard();
            const hits = (this.data.get(key) ?? 0) + 1;
            this.data.set(key, hits);
            return hits;
         },
         pttl: async (key: string) => {
            guard();
            return this.ttl.get(key) ?? -1;
         },
         pexpire: async (key: string, ms: number) => {
            guard();
            this.ttl.set(key, ms);
            return 1;
         },
         decr: async (key: string) => {
            guard();
            const hits = (this.data.get(key) ?? 0) - 1;
            this.data.set(key, hits);
            return hits;
         },
         del: async (key: string) => {
            guard();
            return this.data.delete(key) ? 1 : 0;
         },
      };
   }
}

function store(server: FakeRedisServer, prefix = 'app') {
   const s = new RedisRateLimitStore({
      prefix,
      getClient: () => server.client(),
   });
   s.init(options);
   return s;
}

describe('RedisRateLimitStore', () => {
   beforeEach(() => jest.clearAllMocks());

   it('shares one counter between two instances', async () => {
      const server = new FakeRedisServer();
      const a = store(server);
      const b = store(server);
      expect((await a.increment('1.2.3.4')).totalHits).toBe(1);
      expect((await b.increment('1.2.3.4')).totalHits).toBe(2);
      expect((await a.increment('1.2.3.4')).totalHits).toBe(3);
   });

   it('keeps counters in the server, so a restarted instance continues counting', async () => {
      const server = new FakeRedisServer();
      await store(server).increment('ip');
      await store(server).increment('ip');
      const restarted = store(server);
      expect((await restarted.increment('ip')).totalHits).toBe(3);
   });

   it('starts the window on the first hit only and repairs a counter without expiry', async () => {
      const server = new FakeRedisServer();
      const s = store(server);
      await s.increment('ip');
      expect(server.ttl.get('rl:app:ip')).toBe(60_000);
      server.ttl.set('rl:app:ip', 5_000);
      const second = await s.increment('ip');
      expect(second.resetTime!.getTime()).toBeLessThanOrEqual(
         Date.now() + 5_000
      );
      expect(server.ttl.get('rl:app:ip')).toBe(5_000);

      // A counter that lost its expiry gets one again on the next hit.
      server.ttl.delete('rl:app:ip');
      await s.increment('ip');
      expect(server.ttl.get('rl:app:ip')).toBe(60_000);
   });

   it('returns a reset time in the future', async () => {
      const info = await store(new FakeRedisServer()).increment('ip');
      expect(info.resetTime!.getTime()).toBeGreaterThan(Date.now());
   });

   it('uses distinct key prefixes per limiter', async () => {
      const server = new FakeRedisServer();
      await store(server, 'app').increment('ip');
      expect((await store(server, 'embed').increment('ip')).totalHits).toBe(1);
      expect([...server.data.keys()].sort()).toEqual([
         'rl:app:ip',
         'rl:embed:ip',
      ]);
   });

   it('decrements and resets a key', async () => {
      const server = new FakeRedisServer();
      const s = store(server);
      await s.increment('ip');
      await s.increment('ip');
      await s.decrement('ip');
      expect(server.data.get('rl:app:ip')).toBe(1);
      await s.resetKey('ip');
      expect(server.data.has('rl:app:ip')).toBe(false);
   });

   it('falls back to memory with one warning when Redis is unavailable', async () => {
      const s = new RedisRateLimitStore({
         prefix: 'app',
         getClient: () => null,
      });
      s.init(options);
      expect((await s.increment('ip')).totalHits).toBe(1);
      expect((await s.increment('ip')).totalHits).toBe(2);
      expect(logger.warn).toHaveBeenCalledTimes(1);
   });

   it('keeps serving through an outage and returns to Redis afterwards', async () => {
      const server = new FakeRedisServer();
      const s = store(server);
      await s.increment('ip');
      server.down = true;
      // The request is still counted, in memory, instead of failing.
      expect((await s.increment('ip')).totalHits).toBe(1);
      await s.decrement('ip');
      await s.resetKey('ip');
      expect(logger.warn).toHaveBeenCalledTimes(1);

      server.down = false;
      expect((await s.increment('ip')).totalHits).toBe(2);
      expect(logger.info).toHaveBeenCalledTimes(1);
   });
});
