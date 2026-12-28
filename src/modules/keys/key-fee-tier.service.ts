// src/modules/keys/key-fee-tier.service.ts
// Per-key 24h trading-volume fee tier resolution (#1534).
//
// A wallet's fee rate for a given key is derived from that wallet's cumulative
// traded volume on the key over a rolling 24h window, compared against the
// thresholds stored in `key_fee_tiers` (seeded per key at registration).

import { prisma } from '../../utils/prisma.utils';
import {
   cacheGetJson,
   cacheInvalidate,
   cacheSetJson,
} from '../../utils/redis.utils';
import { logger } from '../../utils/logger.utils';
import { DEFAULT_JOB_BATCH_SIZE } from '../../constants/pagination.constants';

/** Cached per wallet+key for 60s (acceptance criteria for #1534). */
export const KEY_FEE_TIER_CACHE_TTL_SECONDS = 60;

/**
 * Upper bound on the tier rows read for a key (#1423). The ladder is seeded
 * with DEFAULT_KEY_FEE_TIERS (3 rows) and is unique on (keyId, tierIndex), so
 * this cap sits far above any real ladder while keeping the read bounded.
 */
const MAX_KEY_FEE_TIERS = 100;

/** Rolling volume window. */
export const ROLLING_VOLUME_WINDOW_MS = 24 * 60 * 60 * 1000;

/** 1 XLM in stroops. */
export const STROOPS_PER_XLM = 10_000_000n;

export interface KeyFeeTierDefinition {
   tierIndex: number;
   /** Minimum 24h volume in stroops to qualify for the tier. */
   volumeThreshold: bigint;
   /** Fee rate in basis points. */
   feeBps: number;
}

/**
 * Default tier ladder seeded for every key. Thresholds are expressed in
 * stroops and match the protocol-wide default ladder in
 * `modules/protocol/fee-tier.service.ts` so per-key and protocol fees agree.
 */
export const DEFAULT_KEY_FEE_TIERS: KeyFeeTierDefinition[] = [
   { tierIndex: 0, volumeThreshold: 0n, feeBps: 500 },
   { tierIndex: 1, volumeThreshold: 1_000_000_000_000n, feeBps: 400 }, // 100,000 XLM
   { tierIndex: 2, volumeThreshold: 5_000_000_000_000n, feeBps: 300 }, // 500,000 XLM
];

export interface KeyFeeTierResponse {
   key_id: string;
   wallet: string;
   /** Fee rate in basis points for the wallet's active tier. */
   fee_bps: number;
   /** Zero-based index of the active tier. */
   tier_index: number;
   /** Rolling 24h traded volume in stroops, as a decimal string. */
   volume_24h: string;
   /** Basis point volume still required for the next tier, null at the top tier. */
   volume_to_next_tier: string | null;
   /** Fee rate of the next tier, null at the top tier. */
   next_tier_fee_bps: number | null;
   /** Length of the rolling window used for the calculation, in seconds. */
   window_seconds: number;
}

interface StoredKeyFeeTier {
   tierIndex: number;
   volumeThreshold: unknown;
   feeBps: number;
}

function cacheKey(keyId: string, wallet: string): string {
   return `key:fee-tier:v1:${keyId}:${wallet}`;
}

/** Parses a Prisma Decimal (or string/number) threshold into stroops. */
function toStroops(value: unknown): bigint {
   try {
      return BigInt(String(value ?? '0'));
   } catch {
      return 0n;
   }
}

/**
 * Resolves the active tier for a volume. Tiers are sorted ascending by
 * threshold; the highest tier whose threshold is <= volume wins.
 */
export function resolveKeyFeeTier(
   volume24h: bigint,
   tiers: KeyFeeTierDefinition[]
): {
   active: KeyFeeTierDefinition;
   next: KeyFeeTierDefinition | null;
   volumeToNextTier: bigint | null;
} {
   const sorted = [...tiers].sort((a, b) => {
      if (a.volumeThreshold === b.volumeThreshold) {
         return a.tierIndex - b.tierIndex;
      }
      return a.volumeThreshold < b.volumeThreshold ? -1 : 1;
   });

   if (sorted.length === 0) {
      // Defensive: an unseeded key still gets an answer rather than a 500.
      return {
         active: DEFAULT_KEY_FEE_TIERS[0],
         next: null,
         volumeToNextTier: null,
      };
   }

   let activeIndex = 0;
   for (let i = 0; i < sorted.length; i++) {
      if (volume24h >= sorted[i].volumeThreshold) {
         activeIndex = i;
      }
   }

   const active = sorted[activeIndex];
   const next = activeIndex + 1 < sorted.length ? sorted[activeIndex + 1] : null;
   const volumeToNextTier = next ? next.volumeThreshold - volume24h : null;

   return { active, next, volumeToNextTier };
}

/**
 * Seeds the default tier ladder for a key. Idempotent: existing rows are
 * updated in place so a re-run cannot create duplicate tiers.
 */
export async function seedKeyFeeTiers(
   keyId: string,
   tiers: KeyFeeTierDefinition[] = DEFAULT_KEY_FEE_TIERS
): Promise<void> {
   await Promise.all(
      tiers.map(tier =>
         prisma.keyFeeTier.upsert({
            where: {
               keyId_tierIndex: { keyId, tierIndex: tier.tierIndex },
            },
            create: {
               keyId,
               tierIndex: tier.tierIndex,
               volumeThreshold: tier.volumeThreshold.toString(),
               feeBps: tier.feeBps,
            },
            update: {
               volumeThreshold: tier.volumeThreshold.toString(),
               feeBps: tier.feeBps,
            },
         })
      )
   );
}

/**
 * Loads the tiers configured for a key, seeding the defaults on first read so
 * keys registered before this feature existed still resolve a tier.
 */
export async function loadKeyFeeTiers(
   keyId: string
): Promise<KeyFeeTierDefinition[]> {
   const rows = (await prisma.keyFeeTier.findMany({
      where: { keyId },
      orderBy: { tierIndex: 'asc' },
      take: MAX_KEY_FEE_TIERS,
   })) as StoredKeyFeeTier[] | null;

   if (rows && rows.length > 0) {
      return rows.map(row => ({
         tierIndex: row.tierIndex,
         volumeThreshold: toStroops(row.volumeThreshold),
         feeBps: row.feeBps,
      }));
   }

   await seedKeyFeeTiers(keyId);
   return [...DEFAULT_KEY_FEE_TIERS];
}

/**
 * Sums the wallet's traded volume on a key inside the rolling 24h window.
 * Uses an explicit upper and lower bound so trades older than 24h (or dated in
 * the future by clock skew) are excluded.
 *
 * Trades are read in cursor-paginated batches and every row in the window is
 * summed, so the total matches a single unbounded read (#1423). A `take` cap
 * without pagination would silently drop volume.
 */
export async function calculateWallet24hVolume(
   keyId: string,
   wallet: string,
   now: Date = new Date()
): Promise<bigint> {
   const windowStart = new Date(now.getTime() - ROLLING_VOLUME_WINDOW_MS);

   let total = 0n;
   let cursor: string | undefined;

   for (;;) {
      const trades = await prisma.trade.findMany({
         where: {
            creatorId: keyId,
            buyer: wallet,
            timestamp: {
               gte: windowStart,
               lte: now,
            },
         },
         orderBy: { id: 'asc' },
         take: DEFAULT_JOB_BATCH_SIZE,
         ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
         select: { id: true, price: true },
      });

      if (!trades || trades.length === 0) {
         break;
      }

      for (const trade of trades) {
         try {
            const price = BigInt(String(trade.price ?? '0'));
            if (price > 0n) {
               total += price;
            }
         } catch {
            logger.warn(
               { keyId, wallet, price: trade.price },
               'Skipping trade with non-integer price while summing 24h fee tier volume'
            );
         }
      }

      if (trades.length < DEFAULT_JOB_BATCH_SIZE) {
         break;
      }

      cursor = trades[trades.length - 1].id;
   }

   return total;
}

/**
 * Returns the wallet's active fee tier for a key: fee rate, tier index, 24h
 * volume and the gap to the next tier. Cached per wallet+key for 60s.
 */
export async function getKeyFeeTier(
   keyId: string,
   wallet: string,
   now: Date = new Date()
): Promise<KeyFeeTierResponse> {
   const trimmedKeyId = keyId.trim();
   const trimmedWallet = wallet.trim();
   const key = cacheKey(trimmedKeyId, trimmedWallet);

   try {
      const cached = await cacheGetJson<KeyFeeTierResponse>(key);
      if (cached && typeof cached.fee_bps === 'number') {
         return cached;
      }
   } catch (error) {
      logger.warn({ error, key }, 'Fee tier cache read failed; recomputing');
   }

   const [tiers, volume24h] = await Promise.all([
      loadKeyFeeTiers(trimmedKeyId),
      calculateWallet24hVolume(trimmedKeyId, trimmedWallet, now),
   ]);

   const { active, next, volumeToNextTier } = resolveKeyFeeTier(
      volume24h,
      tiers
   );

   const result: KeyFeeTierResponse = {
      key_id: trimmedKeyId,
      wallet: trimmedWallet,
      fee_bps: active.feeBps,
      tier_index: active.tierIndex,
      volume_24h: volume24h.toString(),
      volume_to_next_tier: volumeToNextTier === null ? null : volumeToNextTier.toString(),
      next_tier_fee_bps: next ? next.feeBps : null,
      window_seconds: ROLLING_VOLUME_WINDOW_MS / 1000,
   };

   try {
      await cacheSetJson(key, result, KEY_FEE_TIER_CACHE_TTL_SECONDS);
   } catch (error) {
      logger.warn({ error, key }, 'Fee tier cache write failed');
   }

   return result;
}

/** Drops the cached tier for a wallet+key (call after a new trade lands). */
export async function invalidateKeyFeeTier(
   keyId: string,
   wallet: string
): Promise<void> {
   try {
      await cacheInvalidate(cacheKey(keyId.trim(), wallet.trim()));
   } catch (error) {
      logger.warn({ error, keyId, wallet }, 'Failed to invalidate key fee tier cache');
   }
}
