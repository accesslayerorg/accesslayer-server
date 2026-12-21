// Unit tests for the dedicated auth endpoint rate limiter (#1463).

const mockEnvConfig = {
   AUTH_RATE_LIMIT_WINDOW_MS: 15 * 60 * 1000,
   AUTH_RATE_LIMIT_MAX: 20,
   AUTH_RATE_LIMIT_ACCOUNT_MAX: 10,
   AUTH_RATE_LIMIT_VIOLATION_LOG_THRESHOLD: 3,
};

jest.mock('../config', () => ({
   envConfig: mockEnvConfig,
}));

jest.mock('../utils/logger.utils', () => ({
   logger: {
      warn: jest.fn(),
      error: jest.fn(),
      debug: jest.fn(),
      info: jest.fn(),
   },
}));

jest.mock('../utils/redis.utils', () => ({
   getRedis: jest.fn(),
}));

function buildFakeRedis() {
   const store = new Map<string, Array<{ score: number; member: string }>>();
   const counters = new Map<string, number>();

   function runCommand(command: string, args: unknown[]) {
      const key = args[0] as string;
      switch (command) {
         case 'zremrangebyscore': {
            const max = args[2] as number;
            const entries = store.get(key) ?? [];
            const kept = entries.filter(entry => entry.score > max);
            store.set(key, kept);
            return entries.length - kept.length;
         }
         case 'zadd': {
            const score = args[1] as number;
            const member = args[2] as string;
            const entries = store.get(key) ?? [];
            entries.push({ score, member });
            store.set(key, entries);
            return 1;
         }
         case 'zcard':
            return (store.get(key) ?? []).length;
         case 'pexpire':
            return 1;
         default:
            return 0;
      }
   }

   const redis = {
      pipeline: jest.fn(() => {
         const queued: Array<[string, unknown[]]> = [];
         const pipeline: Record<string, unknown> = {};
         for (const command of [
            'zremrangebyscore',
            'zadd',
            'zcard',
            'pexpire',
         ]) {
            pipeline[command] = (...args: unknown[]) => {
               queued.push([command, args]);
               return pipeline;
            };
         }
         pipeline.exec = jest.fn(async () =>
            queued.map(([command, args]) => [null, runCommand(command, args)])
         );
         return pipeline;
      }),
      incr: jest.fn(async (key: string) => {
         const next = (counters.get(key) ?? 0) + 1;
         counters.set(key, next);
         return next;
      }),
      expire: jest.fn(async () => 1),
      del: jest.fn(async (key: string) => {
         store.delete(key);
         counters.delete(key);
         return 1;
      }),
      __store: store,
      __counters: counters,
   };

   return redis;
}

import { getRedis } from '../utils/redis.utils';
import { logger } from '../utils/logger.utils';
import {
   authRateLimit,
   extractAccountIdentifier,
} from './auth-rate-limit.middleware';

const mockGetRedis = getRedis as jest.Mock;
const mockLogger = logger as unknown as {
   warn: jest.Mock;
   error: jest.Mock;
};

function makeReq(overrides: Partial<Record<string, unknown>> = {}): any {
   return {
      method: 'POST',
      path: '/login',
      body: {},
      headers: {},
      ip: '203.0.113.10',
      socket: {},
      ...overrides,
   };
}

function makeRes(): any {
   const res: any = {};
   res.status = jest.fn().mockReturnValue(res);
   res.json = jest.fn().mockReturnValue(res);
   res.set = jest.fn().mockReturnValue(res);
   return res;
}

describe('authRateLimit', () => {
   beforeEach(() => {
      jest.clearAllMocks();
      mockGetRedis.mockReturnValue(buildFakeRedis());
   });

   it('allows requests under the configured IP limit', async () => {
      const limiter = authRateLimit({ scope: 'login', ipMax: 3 });
      const redis = buildFakeRedis();
      mockGetRedis.mockReturnValue(redis);

      for (let i = 0; i < 3; i += 1) {
         const res = makeRes();
         const next = jest.fn();
         await limiter(makeReq(), res, next);
         expect(next).toHaveBeenCalledTimes(1);
         expect(res.status).not.toHaveBeenCalled();
      }
   });

   it('returns the shared 429 error with Retry-After when the IP limit is exceeded', async () => {
      const limiter = authRateLimit({
         scope: 'login',
         windowMs: 60_000,
         ipMax: 2,
      });
      const redis = buildFakeRedis();
      mockGetRedis.mockReturnValue(redis);

      for (let i = 0; i < 2; i += 1) {
         await limiter(makeReq(), makeRes(), jest.fn());
      }

      const res = makeRes();
      const next = jest.fn();
      await limiter(makeReq(), res, next);

      expect(next).not.toHaveBeenCalled();
      expect(res.status).toHaveBeenCalledWith(429);
      expect(res.set).toHaveBeenCalledWith('Retry-After', '60');
      const body = res.json.mock.calls[0][0];
      expect(body.type).toBe('RATE_LIMIT_EXCEEDED');
      expect(body.retryAfterSeconds).toBe(60);
      expect(body.timestamp).toEqual(expect.any(String));
   });

   it('keys limits by account or wallet even when the IP changes', async () => {
      const limiter = authRateLimit({
         scope: 'register',
         ipMax: 100,
         accountMax: 2,
      });
      const redis = buildFakeRedis();
      mockGetRedis.mockReturnValue(redis);

      const body = { email: 'User@Example.com' };
      for (let i = 0; i < 2; i += 1) {
         const res = makeRes();
         const next = jest.fn();
         await limiter(makeReq({ body, ip: `198.51.100.${i + 1}` }), res, next);
         expect(next).toHaveBeenCalledTimes(1);
      }

      const res = makeRes();
      const next = jest.fn();
      await limiter(makeReq({ body, ip: '198.51.100.99' }), res, next);

      expect(next).not.toHaveBeenCalled();
      expect(res.status).toHaveBeenCalledWith(429);
      expect(Array.from(redis.__store.keys())).toEqual(
         expect.arrayContaining(['rl:auth:account:register:user@example.com'])
      );
   });

   it('resets the limit after the sliding window expires', async () => {
      const limiter = authRateLimit({
         scope: 'challenge',
         windowMs: 50,
         ipMax: 1,
      });
      const redis = buildFakeRedis();
      mockGetRedis.mockReturnValue(redis);

      const firstRes = makeRes();
      const firstNext = jest.fn();
      await limiter(
         makeReq({ body: { wallet_address: 'GWALLET' } }),
         firstRes,
         firstNext
      );
      expect(firstNext).toHaveBeenCalledTimes(1);

      const blockedRes = makeRes();
      const blockedNext = jest.fn();
      await limiter(
         makeReq({ body: { wallet_address: 'GWALLET' } }),
         blockedRes,
         blockedNext
      );
      expect(blockedNext).not.toHaveBeenCalled();
      expect(blockedRes.status).toHaveBeenCalledWith(429);

      await new Promise(resolve => setTimeout(resolve, 60));

      const afterRes = makeRes();
      const afterNext = jest.fn();
      await limiter(
         makeReq({ body: { wallet_address: 'GWALLET' } }),
         afterRes,
         afterNext
      );
      expect(afterNext).toHaveBeenCalledTimes(1);
      expect(afterRes.status).not.toHaveBeenCalled();
   });

   it('logs each rejection and escalates after repeated violations from one IP', async () => {
      const limiter = authRateLimit({
         scope: 'login',
         ipMax: 1,
         violationLogThreshold: 2,
      });
      const redis = buildFakeRedis();
      mockGetRedis.mockReturnValue(redis);

      await limiter(makeReq(), makeRes(), jest.fn());

      const firstBlocked = makeRes();
      await limiter(makeReq(), firstBlocked, jest.fn());
      expect(firstBlocked.status).toHaveBeenCalledWith(429);
      expect(mockLogger.warn).toHaveBeenCalledWith(
         expect.objectContaining({
            type: 'auth_rate_limit_exceeded',
            scope: 'login',
         }),
         'Authentication rate limit exceeded'
      );
      expect(mockLogger.error).not.toHaveBeenCalled();

      const secondBlocked = makeRes();
      await limiter(makeReq(), secondBlocked, jest.fn());
      expect(secondBlocked.status).toHaveBeenCalledWith(429);
      expect(mockLogger.error).toHaveBeenCalledWith(
         expect.objectContaining({
            type: 'auth_rate_limit_repeated_violation',
            scope: 'login',
            violationCount: 2,
         }),
         'Repeated authentication rate limit violations detected'
      );
   });

   it('fails open when Redis is unavailable', async () => {
      mockGetRedis.mockReturnValue(null);
      const limiter = authRateLimit({ scope: 'login', ipMax: 1 });

      const res = makeRes();
      const next = jest.fn();
      await limiter(makeReq(), res, next);

      expect(next).toHaveBeenCalledTimes(1);
      expect(res.status).not.toHaveBeenCalled();
   });

   it('fails open when a Redis command throws', async () => {
      const limiter = authRateLimit({ scope: 'login', ipMax: 1 });
      mockGetRedis.mockReturnValue({
         pipeline: () => {
            throw new Error('redis down');
         },
      });

      const res = makeRes();
      const next = jest.fn();
      await limiter(makeReq(), res, next);

      expect(next).toHaveBeenCalledTimes(1);
      expect(res.status).not.toHaveBeenCalled();
   });

   it('extracts account identifiers from body fields and refresh tokens', () => {
      expect(
         extractAccountIdentifier(makeReq({ body: { wallet_address: 'GABC' } }))
      ).toBe('gabc');
      expect(
         extractAccountIdentifier(makeReq({ body: { email: 'A@B.com' } }))
      ).toBe('a@b.com');

      const header = Buffer.from(
         JSON.stringify({ alg: 'HS256', typ: 'JWT' })
      ).toString('base64url');
      const payload = Buffer.from(
         JSON.stringify({ sub: 'user-123', wallet: 'GWALLET' })
      ).toString('base64url');
      const token = `${header}.${payload}.signature`;
      expect(
         extractAccountIdentifier(
            makeReq({ headers: { authorization: `Bearer ${token}` } })
         )
      ).toBe('gwallet');
      expect(extractAccountIdentifier(makeReq({ body: { token } }))).toBe(
         'gwallet'
      );
   });
});
