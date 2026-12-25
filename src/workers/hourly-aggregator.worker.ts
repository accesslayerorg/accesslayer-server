import { randomUUID } from 'crypto';
import { Prisma } from '@prisma/client';
import { prisma } from '../utils/prisma.utils';
import { logger } from '../utils/logger.utils';

const HOUR_MS = 60 * 60 * 1000;

export function floorToUtcHour(date: Date): Date {
   return new Date(
      Date.UTC(
         date.getUTCFullYear(),
         date.getUTCMonth(),
         date.getUTCDate(),
         date.getUTCHours(),
         0,
         0,
         0
      )
   );
}

/** Rows written per statement; keeps each statement far below the bind-parameter limit. */
export const BUCKET_WRITE_CHUNK_SIZE = 500;

const DECIMAL_PATTERN = /^[0-9]+(\.[0-9]+)?$/;

/**
 * Exact value of a trade: quantity * price as a decimal, never a float.
 * Non-numeric values contribute zero, as the previous implementation did.
 */
export function exactTradeValue(
   quantity: unknown,
   price: unknown
): Prisma.Decimal {
   const q = String(quantity);
   const p = String(price);
   if (!DECIMAL_PATTERN.test(q) || !DECIMAL_PATTERN.test(p)) {
      return new Prisma.Decimal(0);
   }
   return new Prisma.Decimal(q).mul(new Prisma.Decimal(p));
}

/** Volume as stored: exact sum rounded once to the column's 7 decimal places. */
function toStoredVolume(total: Prisma.Decimal): Prisma.Decimal {
   return total.toDecimalPlaces(7, Prisma.Decimal.ROUND_HALF_UP);
}

export interface HourlyBucketAggregate {
   keyId: string;
   bucketStart: Date;
   trades: number;
   /** Volume as a number, for existing callers. Use `volumeExact` for exact amounts. */
   volume: number;
   /** Exact decimal volume string with 7 decimal places. */
   volumeExact: string;
}

export class HourlyAggregator {
   /**
    * Writes buckets with multi-row `INSERT ... ON CONFLICT DO UPDATE` statements
    * in chunks, so N buckets cost ceil(N / chunk) statements instead of N round
    * trips. Rerunning with the same buckets leaves identical rows (idempotent).
    */
   static async writeBuckets(buckets: HourlyBucketAggregate[]): Promise<void> {
      if (buckets.length === 0) return;
      const started = Date.now();
      let statements = 0;

      for (let i = 0; i < buckets.length; i += BUCKET_WRITE_CHUNK_SIZE) {
         const chunk = buckets.slice(i, i + BUCKET_WRITE_CHUNK_SIZE);
         const rows = chunk.map(
            bucket =>
               Prisma.sql`(${randomUUID()}, ${bucket.keyId}, ${bucket.bucketStart}, ${bucket.trades}, ${bucket.volumeExact}::numeric, NOW(), NOW())`
         );
         await prisma.$executeRaw(Prisma.sql`
            INSERT INTO "trade_hourly_stats"
               ("id", "keyId", "bucketStart", "trades", "volume", "createdAt", "updatedAt")
            VALUES ${Prisma.join(rows)}
            ON CONFLICT ("keyId", "bucketStart") DO UPDATE SET
               "trades" = EXCLUDED."trades",
               "volume" = EXCLUDED."volume",
               "updatedAt" = NOW()
         `);
         statements += 1;
      }

      logger.info(
         {
            type: 'hourly_aggregator_write',
            rowsWritten: buckets.length,
            statements,
            durationMs: Date.now() - started,
         },
         'Hourly stat buckets written'
      );
   }

   /**
    * Backfill check: recomputes `[from, to]` exactly from trades and compares
    * with the stored buckets. Returns the buckets whose stored trades or volume
    * differ (including missing ones); empty means the stored totals are exact.
    * Nothing is written.
    */
   static async verifyRange(
      from: Date,
      to: Date,
      batchSize = 500
   ): Promise<{ keyId: string; bucketStart: Date; expected: string; stored: string | null }[]> {
      const start = floorToUtcHour(from);
      const endExclusive = new Date(floorToUtcHour(to).getTime() + HOUR_MS);
      const expected = new Map<string, { keyId: string; bucketStart: Date; trades: number; volume: Prisma.Decimal }>();
      let tradeOffset = 0;

      for (;;) {
         const trades = await prisma.trade.findMany({
            where: { timestamp: { gte: start, lt: endExclusive } },
            orderBy: [{ timestamp: 'asc' }, { id: 'asc' }],
            skip: tradeOffset,
            take: batchSize,
            select: { creatorId: true, quantity: true, price: true, timestamp: true },
         });
         if (trades.length === 0) break;

         for (const trade of trades) {
            const bucketStart = floorToUtcHour(trade.timestamp);
            const key = `${trade.creatorId}::${bucketStart.toISOString()}`;
            const value = exactTradeValue(trade.quantity, trade.price);
            const current = expected.get(key);
            if (current) {
               current.trades += 1;
               current.volume = current.volume.add(value);
            } else {
               expected.set(key, { keyId: trade.creatorId, bucketStart, trades: 1, volume: value });
            }
         }

         if (trades.length < batchSize) break;
         tradeOffset += trades.length;
      }

      const storedByKey = new Map<string, { keyId: string; bucketStart: Date; trades: number; volume: unknown }>();
      let statCursor: string | undefined;

      for (;;) {
         const stored = await prisma.tradeHourlyStat.findMany({
            where: { bucketStart: { gte: start, lt: endExclusive } },
            orderBy: { id: 'asc' },
            take: batchSize,
            ...(statCursor ? { cursor: { id: statCursor }, skip: 1 } : {}),
            select: { id: true, keyId: true, bucketStart: true, trades: true, volume: true },
         });
         if (stored.length === 0) break;

         for (const row of stored) {
            storedByKey.set(`${row.keyId}::${row.bucketStart.toISOString()}`, row);
         }

         if (stored.length < batchSize) break;
         const nextStatCursor = stored[stored.length - 1].id;
         if (!nextStatCursor || nextStatCursor === statCursor) break;
         statCursor = nextStatCursor;
      }

      const mismatches: { keyId: string; bucketStart: Date; expected: string; stored: string | null }[] = [];
      for (const [key, bucket] of expected) {
         const row = storedByKey.get(key);
         const expectedVolume = toStoredVolume(bucket.volume);
         const same =
            row !== undefined &&
            row.trades === bucket.trades &&
            new Prisma.Decimal(String(row.volume)).equals(expectedVolume);
         if (!same) {
            mismatches.push({
               keyId: bucket.keyId,
               bucketStart: bucket.bucketStart,
               expected: expectedVolume.toFixed(7),
               stored: row
                  ? new Prisma.Decimal(String(row.volume)).toFixed(7)
                  : null,
            });
         }
      }
      return mismatches;
   }

   /**
    * Aggregates trades in `[fromInclusive, toExclusive)` into hourly buckets
    * per key and upserts them idempotently into `TradeHourlyStat`.
    */
   static async aggregateRange(
      fromInclusive: Date,
      toExclusive: Date,
      batchSize = 500
   ): Promise<HourlyBucketAggregate[]> {
      const totals = new Map<
         string,
         {
            keyId: string;
            bucketStart: Date;
            trades: number;
            volume: Prisma.Decimal;
         }
      >();
      let tradeOffset = 0;

      for (;;) {
         const trades = await prisma.trade.findMany({
            where: {
               timestamp: {
                  gte: fromInclusive,
                  lt: toExclusive,
               },
            },
            orderBy: [{ timestamp: 'asc' }, { id: 'asc' }],
            skip: tradeOffset,
            take: batchSize,
            select: {
               creatorId: true,
               quantity: true,
               price: true,
               timestamp: true,
            },
         });

         if (trades.length === 0) break;

         for (const trade of trades) {
            const bucketStart = floorToUtcHour(trade.timestamp);
            const mapKey = `${trade.creatorId}::${bucketStart.toISOString()}`;
            const tradeVolume = exactTradeValue(trade.quantity, trade.price);

            const existing = totals.get(mapKey);
            if (existing) {
               existing.trades += 1;
               existing.volume = existing.volume.add(tradeVolume);
            } else {
               totals.set(mapKey, {
                  keyId: trade.creatorId,
                  bucketStart,
                  trades: 1,
                  volume: tradeVolume,
               });
            }
         }

         if (trades.length < batchSize) break;
         tradeOffset += trades.length;
      }

      const results: HourlyBucketAggregate[] = Array.from(totals.values()).map(
         bucket => {
            const stored = toStoredVolume(bucket.volume);
            return {
               keyId: bucket.keyId,
               bucketStart: bucket.bucketStart,
               trades: bucket.trades,
               volume: stored.toNumber(),
               volumeExact: stored.toFixed(7),
            };
         }
      );

      await HourlyAggregator.writeBuckets(results);

      return results;
   }

   /**
    * Updates the current and previous UTC hour buckets from recent trades.
    */
   static async runLive(
      now: Date = new Date()
   ): Promise<HourlyBucketAggregate[]> {
      const currentHour = floorToUtcHour(now);
      const previousHour = new Date(currentHour.getTime() - HOUR_MS);
      const nextHour = new Date(currentHour.getTime() + HOUR_MS);

      const results = await HourlyAggregator.aggregateRange(
         previousHour,
         nextHour
      );
      logger.info(
         {
            type: 'hourly_aggregator_live',
            previousHour: previousHour.toISOString(),
            currentHour: currentHour.toISOString(),
            bucketsUpdated: results.length,
         },
         'Hourly activity aggregation completed'
      );
      return results;
   }

   /**
    * Idempotently backfills historical hourly stats across `[from, to]`.
    */
   static async backfill(
      from: Date,
      to: Date
   ): Promise<HourlyBucketAggregate[]> {
      const start = floorToUtcHour(from);
      const endExclusive = new Date(floorToUtcHour(to).getTime() + HOUR_MS);
      return HourlyAggregator.aggregateRange(start, endExclusive);
   }
}
