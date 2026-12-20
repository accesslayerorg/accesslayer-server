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
   incr(key: string): Promise<number>;
   pttl(key: string): Promise<number>;
   pexpire(key: string, milliseconds: number): Promise<number>;
   decr(key: string): Promise<number>;
   del(key: string): Promise<number>;
}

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

   async increment(key_: string): Promise<ClientRateLimitInfo> {
      const client = this.client();
      if (client) {
         try {
            // INCR is atomic, so concurrent instances never lose a hit. The
            // window starts at the first hit; if a crash left a counter without
            // an expiry, the next hit repairs it so it cannot live forever.
            const key = this.key(key_);
            const totalHits = await client.incr(key);
            let ttl = totalHits === 1 ? -1 : await client.pttl(key);
            if (ttl < 0) {
               await client.pexpire(key, this.windowMs);
               ttl = this.windowMs;
            }
            this.markHealthy();
            return { totalHits, resetTime: new Date(Date.now() + ttl) };
         } catch (error) {
            this.markDegraded(errorMessage(error));
         }
      }
      return this.fallback.increment(key_);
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
