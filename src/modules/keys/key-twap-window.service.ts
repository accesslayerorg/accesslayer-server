import { prisma } from '../../utils/prisma.utils';
import {
   cacheGetJson,
   cacheSetJson,
   cacheInvalidate,
} from '../../utils/redis.utils';
import {
   computeTwapFromSnapshots,
   type TwapSnapshotPoint,
} from './key-twap.service';

import {
   TWAP_WINDOW_MS,
   type TwapWindow,
} from '../../constants/twap-window.constants';
export {
   TWAP_WINDOW_KEYS,
   TWAP_WINDOW_MS,
   type TwapWindow,
} from '../../constants/twap-window.constants';

// Ledgers close every ~5 seconds on Stellar/Soroban
export const TWAP_WINDOW_LEDGERS: Record<TwapWindow, number> = {
   '1h': 720,
   '4h': 2880,
   '24h': 17280,
   '7d': 120960,
};

export const TWAP_CACHE_TTL_SECONDS: Record<TwapWindow, number> = {
   '1h': 60 * 60,
   '4h': 4 * 60 * 60,
   '24h': 24 * 60 * 60,
   '7d': 7 * 24 * 60 * 60,
};

export interface TwapResult {
   keyId: string;
   window: TwapWindow;
   windowLedgers: number;
   twapPrice: string | null;
   spotPrice: string;
   snapshotCount: number;
}

export function buildTwapCacheKey(keyId: string, window: TwapWindow): string {
   return `key:twap:${keyId}:${window}`;
}

export const TWAP_HISTORY_CACHE_TTL_SECONDS = 30;

export function buildTwapHistoryCacheKey(
   keyId: string,
   windowSeconds: number
): string {
   return `key:twap:${keyId}:${windowSeconds}`;
}

export interface TwapHistoryResult {
   twap_price: string;
   snapshot_count: number;
   window_start: string;
   window_end: string;
}

interface HistoryRow {
   timestamp: Date;
   price: bigint;
}

interface HistorySource {
   hasSource: boolean;
   rows: HistoryRow[];
   prior: HistoryRow | null;
}

function toHistoryDate(value: unknown): Date | null {
   if (value instanceof Date) {
      return Number.isNaN(value.getTime()) ? null : value;
   }
   if (typeof value === 'string' || typeof value === 'number') {
      const parsed = new Date(value);
      return Number.isNaN(parsed.getTime()) ? null : parsed;
   }
   return null;
}

function toHistoryPrice(value: unknown): bigint | null {
   if (typeof value === 'bigint') {
      return value;
   }
   if (typeof value === 'number' && Number.isInteger(value)) {
      return BigInt(value);
   }
   if (typeof value === 'string' && value.trim() !== '') {
      try {
         return BigInt(value.trim());
      } catch {
         return null;
      }
   }
   return null;
}

function normalizeHistoryRow(row: unknown): HistoryRow | null {
   if (!row || typeof row !== 'object') {
      return null;
   }
   const record = row as Record<string, unknown>;
   const timestamp = toHistoryDate(
      record.recordedAt ??
         record.timestamp ??
         record.createdAt ??
         record.indexedAt
   );
   const price = toHistoryPrice(
      record.price ?? record.twapPrice ?? record.value
   );
   if (!timestamp || price === null) {
      return null;
   }
   return { timestamp, price };
}

async function loadHistorySource(
   keyId: string,
   windowStart: Date,
   now: Date
): Promise<HistorySource> {
   const client = prisma as unknown as Record<string, any>;
   const candidates: Array<{ model: any; ownerField: string }> = [];
   if (client.creatorPriceHistory?.findMany) {
      candidates.push({
         model: client.creatorPriceHistory,
         ownerField: 'creatorId',
      });
   }
   if (client.keyPriceSnapshot?.findMany) {
      candidates.push({ model: client.keyPriceSnapshot, ownerField: 'keyId' });
   }

   for (const { model, ownerField } of candidates) {
      const whereBase = { [ownerField]: keyId };
      const rawRows = await model.findMany({
         where: { ...whereBase, recordedAt: { gte: windowStart, lte: now } },
         orderBy: { recordedAt: 'asc' },
      });
      const rows = ((rawRows ?? []) as unknown[])
         .map(normalizeHistoryRow)
         .filter((row): row is HistoryRow => row !== null);

      let prior: HistoryRow | null = null;
      if (typeof model.findFirst === 'function') {
         const rawPrior = await model.findFirst({
            where: { ...whereBase, recordedAt: { lt: windowStart } },
            orderBy: { recordedAt: 'desc' },
         });
         prior = normalizeHistoryRow(rawPrior);
      }

      if (rows.length > 0 || prior !== null) {
         return { hasSource: true, rows, prior };
      }
   }

   return { hasSource: false, rows: [], prior: null };
}

/**
 * Computes the TWAP over an arbitrary window in seconds from indexed price
 * snapshots. When the requested window is longer than the available history,
 * the effective start is clamped to the earliest snapshot so the result is
 * the TWAP over the full available range. Returns null when the key has no
 * price snapshot history at all.
 */
export async function getKeyTwapHistory(
   creatorId: string,
   windowSeconds: number,
   now: Date = new Date()
): Promise<TwapHistoryResult | null> {
   const cacheKey = buildTwapHistoryCacheKey(creatorId, windowSeconds);
   const cached = await cacheGetJson<TwapHistoryResult>(cacheKey);
   if (cached !== null) {
      return cached;
   }

   const requestedStart = new Date(now.getTime() - windowSeconds * 1000);
   const source = await loadHistorySource(creatorId, requestedStart, now);
   if (!source.hasSource) {
      return null;
   }

   const effectiveStart = source.prior
      ? requestedStart
      : source.rows.length > 0
        ? source.rows[0].timestamp
        : requestedStart;

   const twap = computeTwapFromSnapshots(
      source.prior?.price ?? null,
      source.rows.map(
         (row): TwapSnapshotPoint => ({
            timestamp: row.timestamp,
            price: row.price,
         })
      ),
      effectiveStart.getTime(),
      now.getTime()
   );

   if (twap === null) {
      return null;
   }

   const result: TwapHistoryResult = {
      twap_price: twap.toString(),
      snapshot_count: source.rows.length,
      window_start: effectiveStart.toISOString(),
      window_end: now.toISOString(),
   };

   await cacheSetJson(cacheKey, result, TWAP_HISTORY_CACHE_TTL_SECONDS);
   return result;
}

export async function invalidateKeyTwapCache(keyId: string): Promise<void> {
   await cacheInvalidate(`key:twap:${keyId}:*`);
}

export async function getKeyTwap(
   creatorId: string,
   window: TwapWindow,
   now: Date = new Date()
): Promise<TwapResult> {
   const cacheKey = buildTwapCacheKey(creatorId, window);
   const cached = await cacheGetJson<TwapResult>(cacheKey);
   if (cached !== null) {
      return cached;
   }

   const windowMs = TWAP_WINDOW_MS[window];
   const windowLedgers = TWAP_WINDOW_LEDGERS[window];
   const windowStart = new Date(now.getTime() - windowMs);

   const [prior, snapshots, priceSnapshot] = await Promise.all([
      prisma.creatorPriceHistory.findFirst({
         where: { creatorId, recordedAt: { lt: windowStart } },
         orderBy: { recordedAt: 'desc' },
         select: { price: true, recordedAt: true },
      }),
      prisma.creatorPriceHistory.findMany({
         where: {
            creatorId,
            recordedAt: { gte: windowStart, lte: now },
         },
         orderBy: { recordedAt: 'asc' },
      }),
      prisma.creatorPriceSnapshot.findUnique({
         where: { creatorId },
         select: { currentPrice: true },
      }),
   ]);

   const spotPrice = priceSnapshot
      ? priceSnapshot.currentPrice.toString()
      : snapshots.length > 0
        ? snapshots[snapshots.length - 1].price.toString()
        : prior
          ? prior.price.toString()
          : '0';

   const twap = computeTwapFromSnapshots(
      prior?.price ?? null,
      snapshots.map(
         (snapshot: {
            price: bigint;
            recordedAt: Date;
         }): TwapSnapshotPoint => ({
            timestamp: snapshot.recordedAt,
            price: snapshot.price,
         })
      ),
      windowStart.getTime(),
      now.getTime()
   );

   const result: TwapResult = {
      keyId: creatorId,
      window,
      windowLedgers,
      // A new or quiet key still has a useful price; use the latest spot when
      // the history table contains no observation for this window.
      twapPrice: (twap ?? BigInt(spotPrice)).toString(),
      spotPrice,
      snapshotCount: snapshots.length,
   };

   await cacheSetJson(cacheKey, result, TWAP_CACHE_TTL_SECONDS[window]);
   return result;
}
