// src/utils/redis-rate-limit-store.ts
//
// express-rate-limit store that keeps counters in Redis so every API instance
// shares one limit and counters survive a restart (#1500).
//
// Each limiter gets its own key prefix. When Redis is not configured, not
// reachable, or a command fails, the store falls back to a per-process memory
// store and logs a warning (once per outage), so a Redis problem never takes
// the API down. Limits and headers are unchanged: only the storage differs.

import { MemoryStore } from 'express-rate-limit';
import type { ClientRateLimitInfo, Options, Store } from 'express-rate-limit';
import { getRedisClient } from './redis.utils';
import { logger } from './logger.utils';

/** The subset of the ioredis client the store needs. */
export interface RateLimitRedisClient {
   eval(script: string, numKeys: number, ...args: string[]): Promise<unknown>;
   decr(key: string): Promise<number>;
   del(key: string): Promise<number>;
}

// Atomically count a hit; the first hit of a window starts its expiry.
const INCREMENT_SCRIPT = `
local hits = redis.call('INCR', KEYS[1])
if hits == 1 then redis.call('PEXPIRE', KEYS[1], ARGV[1]) end
return { hits, redis.call('PTTL', KEYS[1]) }
`;

function errorMessage(error: unknown): string {
   return error instanceof Error ? error.message : String(error);
}

export interface RedisRateLimitStoreOptions {
   /** Distinct per limiter, for example `app`. */
   prefix: string;
   /** Resolves the Redis client; `null` means Redis is unavailable. */
   getClient?: () => RateLimitRedisClient | null;
   /** Store used while Redis is unavailable. */
   fallback?: Store;
}

export class RedisRateLimitStore implements Store {
   readonly prefix: string;
   // Keys are shared between instances, so express-rate-limit must not treat them as local.
   readonly localKeys = false;
   private windowMs = 60_000;
   private readonly getClient: () => RateLimitRedisClient | null;
   private readonly fallback: Store;
   private degraded = false;

   constructor(options: RedisRateLimitStoreOptions) {
      this.prefix = `rl:${options.prefix}:`;
      this.getClient =
         options.getClient ??
         (() => getRedisClient() as unknown as RateLimitRedisClient | null);
      this.fallback = options.fallback ?? new MemoryStore();
   }

   init(options: Options): void {
      this.windowMs = options.windowMs;
      this.fallback.init?.(options);
   }

   private key(key: string): string {
      return `${this.prefix}${key}`;
   }

   /** Redis client when usable, otherwise `null` (after a single warning per outage). */
   private client(): RateLimitRedisClient | null {
      const client = this.getClient();
      if (!client) {
         this.markDegraded('Redis is not available');
         return null;
      }
      return client;
   }

   private markDegraded(reason: string): void {
      if (!this.degraded) {
         this.degraded = true;
         logger.warn(
            { type: 'rate_limit_store_fallback', prefix: this.prefix, reason },
            'Rate limit store is using in-memory counters'
         );
      }
   }

   private markHealthy(): void {
      if (this.degraded) {
         this.degraded = false;
         logger.info(
            { type: 'rate_limit_store_recovered', prefix: this.prefix },
            'Rate limit store is using Redis again'
         );
      }
   }

   async increment(key: string): Promise<ClientRateLimitInfo> {
      const client = this.client();
      if (client) {
         try {
            const result = (await client.eval(
               INCREMENT_SCRIPT,
               1,
               this.key(key),
               String(this.windowMs)
            )) as [number, number];
            this.markHealthy();
            const ttl = result[1] > 0 ? result[1] : this.windowMs;
            return {
               totalHits: Number(result[0]),
               resetTime: new Date(Date.now() + ttl),
            };
         } catch (error) {
            this.markDegraded(errorMessage(error));
         }
      }
      return this.fallback.increment(key);
   }

   async decrement(key: string): Promise<void> {
      const client = this.client();
      if (client) {
         try {
            await client.decr(this.key(key));
            return;
         } catch (error) {
            this.markDegraded(errorMessage(error));
         }
      }
      await this.fallback.decrement(key);
   }

   async resetKey(key: string): Promise<void> {
      const client = this.client();
      if (client) {
         try {
            await client.del(this.key(key));
         } catch (error) {
            this.markDegraded(errorMessage(error));
         }
      }
      await this.fallback.resetKey(key);
   }
}

/** Store for one limiter; give each limiter its own `prefix`. */
export function createRateLimitStore(prefix: string): Store {
   return new RedisRateLimitStore({ prefix });
}
