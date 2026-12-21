// src/modules/nonce/nonce.service.ts
// Service layer for nonce management and replay-protected signed actions (#1039).

import { randomBytes } from 'crypto';
import {
   cacheGetJson,
   cacheSetJson,
   cacheInvalidate,
   getRedisClient,
} from '../../utils/redis.utils';
import { logger } from '../../utils/logger.utils';
import { envConfig } from '../../config';
import {
   NonceAlreadyConsumedError,
   NonceMismatchError,
   NonceContractUnavailableError,
} from './nonce.errors';
import type {
   NonceInfo,
   ConsumeNonceResult,
   ConsumedNonceRecord,
   NonceContractProvider,
} from './nonce.types';
import {
   defaultNonceContractProvider,
   resetTrackedOnChainNonces,
   setTrackedOnChainNonce,
} from './nonce.contract';

export {
   NonceAlreadyConsumedError,
   NonceMismatchError,
   NonceContractUnavailableError,
   type NonceInfo,
   type ConsumeNonceResult,
   type NonceContractProvider,
};

export const DEFAULT_NONCE_CACHE_TTL_SECONDS = 30;
export const CONSUMED_NONCE_TTL_SECONDS = 86400; // 24 hours

const inMemoryConsumedNonces = new Map<string, number>();

export function currentNonceCacheKey(wallet: string): string {
   return `nonce:current:${wallet}`;
}

export function consumedNonceCacheKey(wallet: string, nonce: number): string {
   return `nonce:consumed:${wallet}:${nonce}`;
}

/**
 * Resets in-memory nonce cache and contract tracking for isolated testing.
 */
export function resetNonceStateForTests(): void {
   inMemoryConsumedNonces.clear();
   resetTrackedOnChainNonces();
   resetTradeNonceStateForTests();
}

/** Remove process-local replay guards after their Redis TTL has elapsed. */
export function pruneExpiredConsumedNonces(nowMs: number = Date.now()): number {
   let pruned = 0;
   for (const [key, expiresAt] of inMemoryConsumedNonces) {
      if (expiresAt <= nowMs) {
         inMemoryConsumedNonces.delete(key);
         pruned += 1;
      }
   }
   return pruned;
}

/**
 * Fetches the current nonce for a wallet.
 * Checks Redis cache first. On cache miss, reads from the contract provider and
 * caches the result with a short TTL to reduce contract calls under load.
 */
export async function getWalletNonce(
   wallet: string,
   provider: NonceContractProvider = defaultNonceContractProvider
): Promise<NonceInfo> {
   const cacheKey = currentNonceCacheKey(wallet);
   const cached = await cacheGetJson<{ nonce: number }>(cacheKey);

   if (cached !== null && typeof cached.nonce === 'number') {
      return {
         wallet,
         nonce: cached.nonce,
         cached: true,
      };
   }

   const onChainNonce = await provider.getWalletNonce(wallet);
   const ttlSeconds =
      (envConfig as any).NONCE_CACHE_TTL_SECONDS ??
      DEFAULT_NONCE_CACHE_TTL_SECONDS;

   await cacheSetJson(cacheKey, { nonce: onChainNonce }, ttlSeconds);

   return {
      wallet,
      nonce: onChainNonce,
      cached: false,
   };
}

/**
 * Checks whether a `(wallet, nonce)` pair has already been consumed.
 */
export async function isNonceConsumed(
   wallet: string,
   nonce: number
): Promise<boolean> {
   const key = consumedNonceCacheKey(wallet, nonce);
   const expiresAt = inMemoryConsumedNonces.get(key);
   if (expiresAt !== undefined) {
      if (expiresAt > Date.now()) return true;
      inMemoryConsumedNonces.delete(key);
   }
   const cached = await cacheGetJson<ConsumedNonceRecord>(key);
   return cached !== null;
}

/**
 * Consumes a single-use nonce for a wallet:
 * - Rejects immediately with NonceAlreadyConsumedError (409) if already consumed
 * - Verifies that the nonce matches the expected current nonce
 * - Marks the nonce as consumed in replay storage (TTL 24 hours)
 * - Advances the expected nonce
 * - Immediately invalidates stale current nonce cache
 */
export async function consumeWalletNonce(
   wallet: string,
   nonce: number,
   action?: string,
   provider: NonceContractProvider = defaultNonceContractProvider
): Promise<ConsumeNonceResult> {
   if (await isNonceConsumed(wallet, nonce)) {
      throw new NonceAlreadyConsumedError(wallet, nonce);
   }

   const current = await getWalletNonce(wallet, provider);

   if (nonce < current.nonce) {
      throw new NonceAlreadyConsumedError(wallet, nonce);
   }

   if (nonce !== current.nonce) {
      throw new NonceMismatchError(wallet, current.nonce, nonce);
   }

   const consumedKey = consumedNonceCacheKey(wallet, nonce);
   const consumedAt = Date.now();
   inMemoryConsumedNonces.set(
      consumedKey,
      consumedAt + CONSUMED_NONCE_TTL_SECONDS * 1000
   );

   await cacheSetJson(
      consumedKey,
      {
         wallet,
         nonce,
         action: action ?? 'signed_action',
         consumedAt: new Date().toISOString(),
      },
      CONSUMED_NONCE_TTL_SECONDS
   );

   const nextNonce = nonce + 1;
   setTrackedOnChainNonce(wallet, nextNonce);

   // Clear stale current nonce cache immediately
   await cacheInvalidate(currentNonceCacheKey(wallet));

   logger.info(
      { wallet, consumedNonce: nonce, nextNonce, action },
      'Consumed replay-protected nonce and invalidated stale cache'
   );

   return {
      wallet,
      consumedNonce: nonce,
      nextNonce,
   };
}

/**
 * Helper to validate and consume nonces inside signed admin/governance action flows.
 */
export async function validateSignedActionNonce(
   wallet: string,
   nonce: number,
   action?: string,
   provider: NonceContractProvider = defaultNonceContractProvider
): Promise<ConsumeNonceResult> {
   return consumeWalletNonce(wallet, nonce, action, provider);
}

// ── Trade Nonce Replay Protection (#1194) ──────────────────────────

export const DEFAULT_TRADE_NONCE_TTL_SECONDS = 300; // 5 minutes

export function getTradeNonceTTL(): number {
   return (
      (envConfig as any).TRADE_NONCE_TTL_SECONDS ??
      DEFAULT_TRADE_NONCE_TTL_SECONDS
   );
}

const inMemoryTradeNonces = new Map<string, { nonce: string; expiresAt: number }>();

export function resetTradeNonceStateForTests(): void {
   inMemoryTradeNonces.clear();
}

/**
 * Generates a fresh one-time nonce for a wallet and stores it in Redis with TTL (#1194).
 */
export async function generateTradeNonce(wallet: string): Promise<string> {
   const nonce = randomBytes(16).toString('hex');
   const ttlSeconds = getTradeNonceTTL();
   const expiresAt = Date.now() + ttlSeconds * 1000;

   // In-memory backup for testing / resilience
   inMemoryTradeNonces.set(wallet, { nonce, expiresAt });
   inMemoryTradeNonces.set(`${wallet}:${nonce}`, { nonce, expiresAt });

   const client = getRedisClient();
   if (client) {
      try {
         await client
            .multi()
            .set(`nonce:${wallet}`, nonce, 'EX', ttlSeconds)
            .set(`nonce:${wallet}:${nonce}`, nonce, 'EX', ttlSeconds)
            .exec();
      } catch (error) {
         logger.warn(
            { error: (error as Error).message, wallet },
            'Failed to store trade nonce in Redis, falling back to in-memory store'
         );
      }
   }

   return nonce;
}

/**
 * Atomically verifies and consumes a one-time trade nonce from Redis (#1194).
 * Returns true if the nonce was valid and deleted atomically, or false if
 * expired, already consumed, or invalid.
 */
export async function verifyAndConsumeTradeNonce(
   wallet: string,
   nonce: string | number
): Promise<boolean> {
   if (nonce === undefined || nonce === null || String(nonce).trim() === '') {
      return false;
   }

   const nonceStr = String(nonce).trim();
   const client = getRedisClient();

   if (client && client.status === 'ready') {
      try {
         const luaScript = `
            local val1 = redis.call('get', KEYS[1])
            local val2 = redis.call('get', KEYS[2])
            if val1 == ARGV[1] or val2 == ARGV[1] or val2 == '1' then
               redis.call('del', KEYS[1])
               redis.call('del', KEYS[2])
               return 1
            else
               return 0
            end
         `;
         const result = await client.eval(
            luaScript,
            2,
            `nonce:${wallet}`,
            `nonce:${wallet}:${nonceStr}`,
            nonceStr
         );

         if (Number(result) === 1) {
            inMemoryTradeNonces.delete(wallet);
            inMemoryTradeNonces.delete(`${wallet}:${nonceStr}`);
            return true;
         } else {
            return false;
         }
      } catch (error) {
         logger.warn(
            { error: (error as Error).message, wallet },
            'Redis atomic trade nonce verification failed, checking in-memory store'
         );
      }
   }

   // In-memory fallback (when Redis is down, disabled, or mocked in tests)
   const now = Date.now();
   const record1 = inMemoryTradeNonces.get(wallet);
   const record2 = inMemoryTradeNonces.get(`${wallet}:${nonceStr}`);

   const match =
      (record1 && record1.expiresAt > now && record1.nonce === nonceStr) ||
      (record2 && record2.expiresAt > now && record2.nonce === nonceStr);

   if (match) {
      inMemoryTradeNonces.delete(wallet);
      inMemoryTradeNonces.delete(`${wallet}:${nonceStr}`);
      return true;
   }

   return false;
}
