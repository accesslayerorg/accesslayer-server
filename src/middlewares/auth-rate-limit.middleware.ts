// src/middlewares/auth-rate-limit.middleware.ts
// Dedicated Redis-backed sliding-window rate limiter for authentication
// endpoints (#1463).
//
// Credential endpoints (/auth/login, /auth/register, /auth/refresh,
// /auth/challenge and /auth/passkey/*) need tighter limits than the global
// appRateLimit, and those limits must hold across API instances. Counters are
// stored in Redis sorted sets and keyed by:
//   - client IP, and
//   - account/email or wallet when the request carries one (body field or JWT
//     subject/wallet claim).
// A request is rejected if either bucket exceeds its configured limit.
//
// Unlike the global limiter, rejected requests are logged for security
// monitoring. Once the same IP exceeds the limit repeatedly within the
// window, the log is escalated as a repeated violation event.

import type { Request, Response, NextFunction } from 'express';
import { randomUUID } from 'crypto';
import { getRedis } from '../utils/redis.utils';
import { envConfig } from '../config';
import { logger } from '../utils/logger.utils';
import { sendRateLimitError } from '../utils/rate-limit-response.utils';
import { decodeJwt, extractBearerToken } from '../utils/jwt.utils';

export interface AuthRateLimitOptions {
   /** Namespaced per auth route so separate endpoints do not share buckets. */
   scope: string;
   /** Sliding window in milliseconds. Defaults to AUTH_RATE_LIMIT_WINDOW_MS. */
   windowMs?: number;
   /** Max requests per IP per window. Defaults to AUTH_RATE_LIMIT_MAX. */
   ipMax?: number;
   /** Max requests per account/wallet per window. Defaults to AUTH_RATE_LIMIT_ACCOUNT_MAX. */
   accountMax?: number;
   /** Rejections from one IP before escalating to a repeated-violation log. */
   violationLogThreshold?: number;
}

interface Bucket {
   kind: 'ip' | 'account';
   value: string;
   key: string;
   max: number;
   count: number;
}

type RedisClient = NonNullable<ReturnType<typeof getRedis>>;

function normalizeAccount(value: unknown): string | undefined {
   if (typeof value !== 'string') return undefined;
   const trimmed = value.trim();
   return trimmed.length > 0 ? trimmed.toLowerCase() : undefined;
}

function firstAccountFromBody(body: unknown): string | undefined {
   if (!body || typeof body !== 'object') return undefined;
   const record = body as Record<string, unknown>;
   const candidates = [
      record.wallet_address,
      record.walletAddress,
      record.wallet,
      record.email,
      record.account,
   ];
   for (const candidate of candidates) {
      const normalized = normalizeAccount(candidate);
      if (normalized) return normalized;
   }
   return undefined;
}

function accountFromToken(token: string | undefined): string | undefined {
   if (!token) return undefined;
   try {
      const payload = decodeJwt(token);
      if (!payload || typeof payload !== 'object') return undefined;
      const record = payload as Record<string, unknown>;
      return (
         normalizeAccount(record.wallet) ??
         normalizeAccount(record.sub) ??
         undefined
      );
   } catch {
      return undefined;
   }
}

/**
 * Resolve the account or wallet identifier for an auth request, if present.
 * Checks explicit request fields first, then the JWT wallet/subject claim
 * from either the Authorization header or the refresh token body.
 */
export function extractAccountIdentifier(req: Request): string | undefined {
   const direct =
      firstAccountFromBody(req.body) ??
      normalizeAccount(
         (req as Request & { walletAddress?: string }).walletAddress
      );
   if (direct) return direct;

   const bodyToken =
      req.body && typeof req.body === 'object'
         ? (req.body as Record<string, unknown>).token
         : undefined;
   const token =
      extractBearerToken(req.headers.authorization) ??
      (typeof bodyToken === 'string' ? bodyToken : undefined);
   return accountFromToken(token);
}

/**
 * Increment the sliding-window bucket and return the new request count.
 * Kept as a pipeline for a single Redis round trip, matching the existing
 * wallet-rate-limit middleware.
 */
async function consumeBucket(
   redis: RedisClient,
   key: string,
   windowMs: number,
   now: number
): Promise<number> {
   const windowStart = now - windowMs;
   const member = `${now}-${randomUUID()}`;
   const pipeline = redis.pipeline();
   pipeline.zremrangebyscore(key, 0, windowStart);
   pipeline.zadd(key, now, member);
   pipeline.zcard(key);
   pipeline.pexpire(key, windowMs);
   const results = await pipeline.exec();

   const countResult = results?.[2];
   if (countResult && !countResult[0]) {
      const count = Number(countResult[1]);
      return Number.isFinite(count) ? count : 0;
   }
   return 0;
}

async function recordViolation(
   redis: RedisClient,
   key: string,
   windowMs: number
): Promise<number> {
   const count = await redis.incr(key);
   if (count === 1) {
      await redis.expire(key, Math.max(1, Math.ceil(windowMs / 1000)));
   }
   return count;
}

/**
 * Builds the dedicated auth rate limiter middleware. Fails open when Redis is
 * unavailable, consistent with wallet-rate-limit and query-cost-governor:
 * infrastructure outages must not take authentication offline.
 */
export function authRateLimit(options: AuthRateLimitOptions) {
   const { scope } = options;
   const windowMs = options.windowMs ?? envConfig.AUTH_RATE_LIMIT_WINDOW_MS;
   const ipMax = options.ipMax ?? envConfig.AUTH_RATE_LIMIT_MAX;
   const accountMax =
      options.accountMax ?? envConfig.AUTH_RATE_LIMIT_ACCOUNT_MAX;
   const violationLogThreshold =
      options.violationLogThreshold ??
      envConfig.AUTH_RATE_LIMIT_VIOLATION_LOG_THRESHOLD;

   return async (
      req: Request,
      res: Response,
      next: NextFunction
   ): Promise<void> => {
      const redis = getRedis();
      if (!redis) {
         next();
         return;
      }

      const ip = req.ip ?? req.socket?.remoteAddress ?? 'unknown';
      const account = extractAccountIdentifier(req);
      const now = Date.now();

      const buckets: Bucket[] = [
         {
            kind: 'ip',
            value: ip,
            key: `rl:auth:ip:${scope}:${ip}`,
            max: ipMax,
            count: 0,
         },
      ];
      if (account) {
         buckets.push({
            kind: 'account',
            value: account,
            key: `rl:auth:account:${scope}:${account}`,
            max: accountMax,
            count: 0,
         });
      }

      try {
         for (const bucket of buckets) {
            bucket.count = await consumeBucket(
               redis,
               bucket.key,
               windowMs,
               now
            );
         }
      } catch (error) {
         logger.error(
            { error, scope, ip, account, route: req.path },
            'Auth rate limit check failed; allowing request through (fail open)'
         );
         next();
         return;
      }

      const violated = buckets.filter(bucket => bucket.count > bucket.max);
      if (violated.length === 0) {
         next();
         return;
      }

      const retryAfterSeconds = Math.max(1, Math.ceil(windowMs / 1000));
      const violationKey = `rl:auth:violations:${scope}:${ip}`;
      let violationCount = 1;

      try {
         violationCount = await recordViolation(redis, violationKey, windowMs);
      } catch (error) {
         logger.error(
            { error, scope, ip, account, route: req.path },
            'Failed to record auth rate limit violation count'
         );
      }

      const logDetails = {
         scope,
         route: req.method + ' ' + req.path,
         ip,
         account,
         limits: violated.map(bucket => ({
            kind: bucket.kind,
            max: bucket.max,
            count: bucket.count,
         })),
         retryAfterSeconds,
         violationCount,
         timestamp: new Date(now).toISOString(),
      };

      if (violationCount >= violationLogThreshold) {
         logger.error(
            {
               type: 'auth_rate_limit_repeated_violation',
               ...logDetails,
            },
            'Repeated authentication rate limit violations detected'
         );
      } else {
         logger.warn(
            {
               type: 'auth_rate_limit_exceeded',
               ...logDetails,
            },
            'Authentication rate limit exceeded'
         );
      }

      sendRateLimitError(res, retryAfterSeconds);
   };
}
