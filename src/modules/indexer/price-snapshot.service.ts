// src/modules/indexer/price-snapshot.service.ts
// Indexer-side writes to the creator_price_snapshots read model and the
// creator_price_history append-only log (#893).
// Called on every BUY or SELL trade event.

import { prisma } from '../../utils/prisma.utils';
import { evaluatePriceAlertsForMovement } from '../alerts/alert.service';
import { logger } from '../../utils/logger.utils';

export type PriceSnapshotDirection = 'BUY' | 'SELL';

function buildKeyPriceSnapshotWrite(
   creatorId: string,
   price: bigint,
   supply: bigint,
   direction: PriceSnapshotDirection,
   tradeAt: Date,
   ledger?: number
): unknown {
   const model = (
      prisma as unknown as {
         keyPriceSnapshot?: { create?: (args: unknown) => unknown };
      }
   ).keyPriceSnapshot;
   if (!model || typeof model.create !== 'function') {
      return null;
   }
   return model.create({
      data: {
         keyId: creatorId,
         price,
         supply,
         direction,
         recordedAt: tradeAt,
         ledger: ledger ?? null,
      },
   });
}

export interface TradeEventPayload {
   creatorId: string;
   /** Trade price in stroops */
   price: bigint;
   /** ISO timestamp of the trade */
   tradeAt: Date;
   /** Ledger sequence number the trade was included in */
   ledger?: number;
   /**
    * Circulating supply immediately after the trade. Optional for
    * backward-compatibility with older callers — defaults to 0n when
    * omitted. The indexer pipeline always supplies this (#893).
    */
   supply?: bigint;
   /**
    * Trade direction that produced this price point. Optional for
    * backward-compatibility with older callers — defaults to 'BUY' when
    * omitted. The indexer pipeline always supplies this (#893).
    */
   direction?: PriceSnapshotDirection;
}

/**
 * Upsert the price snapshot for a creator after a trade event, and append
 * a row to the price history log used for TWAP calculations and historical
 * price charts (#893).
 *
 * - On first trade: creates the row with currentPrice = price, price24hAgo = 0.
 * - On subsequent trades: updates currentPrice; price24hAgo is updated separately
 *   by a scheduled job (or set inline when the existing record is >24 h old).
 * - The CreatorPriceSnapshot upsert and the CreatorPriceHistory insert are
 *   written together in a single database transaction so the "current
 *   price" read model and the historical log never diverge: either both
 *   writes land, or neither does.
 *
 * Idempotent: re-processing the same event produces the same state.
 */
export async function upsertPriceSnapshot(
   event: TradeEventPayload
): Promise<void> {
   const { creatorId, price, tradeAt, ledger } = event;
   const supply = event.supply ?? 0n;
   const direction: PriceSnapshotDirection = event.direction ?? 'BUY';

   try {
      const existing = await prisma.creatorPriceSnapshot.findUnique({
         where: { creatorId },
      });

      if (!existing) {
         // First ever trade — seed both price fields with current price.
         const keyPriceSnapshotWrite = buildKeyPriceSnapshotWrite(
            creatorId,
            price,
            supply,
            direction,
            tradeAt,
            ledger
         );
         await prisma.$transaction([
            prisma.creatorPriceSnapshot.create({
               data: {
                  creatorId,
                  currentPrice: price,
                  price24hAgo: price,
                  lastTradeAt: tradeAt,
               },
            }),
            prisma.creatorPriceHistory.create({
               data: {
                  creatorId,
                  price,
                  supply,
                  direction,
                  recordedAt: tradeAt,
               },
            }),
            ...(keyPriceSnapshotWrite !== null
               ? [keyPriceSnapshotWrite as any]
               : []),
         ]);
         logger.debug(
            {
               creator_id: creatorId,
               new_price: price.toString(),
               previous_price: null,
               supply: supply.toString(),
               direction,
               ledger: ledger ?? null,
               ingested_at: new Date().toISOString(),
            },
            'price-snapshot: written (first trade)'
         );
         try {
            const { invalidateKeyTwapCache } =
               await import('../keys/key-twap-window.service');
            await invalidateKeyTwapCache(creatorId);
         } catch {
            // Non-critical cache invalidation failure
         }
         return;
      }

      // Idempotency: skip if this event is older than the last recorded trade.
      if (existing.lastTradeAt && tradeAt <= existing.lastTradeAt) {
         logger.debug(
            { creatorId, tradeAt, lastTradeAt: existing.lastTradeAt },
            'price-snapshot: skipping stale event (idempotency guard)'
         );
         return;
      }

      // Promote currentPrice → price24hAgo when the snapshot is older than 24 h.
      const twentyFourHoursAgo = new Date(Date.now() - 24 * 60 * 60 * 1000);
      const shouldRotate24h =
         existing.lastTradeAt && existing.lastTradeAt < twentyFourHoursAgo;

      const keyPriceSnapshotWrite = buildKeyPriceSnapshotWrite(
         creatorId,
         price,
         supply,
         direction,
         tradeAt,
         ledger
      );
      await prisma.$transaction([
         prisma.creatorPriceSnapshot.update({
            where: { creatorId },
            data: {
               currentPrice: price,
               price24hAgo: shouldRotate24h
                  ? existing.currentPrice
                  : existing.price24hAgo,
               lastTradeAt: tradeAt,
            },
         }),
         prisma.creatorPriceHistory.create({
            data: {
               creatorId,
               price,
               supply,
               direction,
               recordedAt: tradeAt,
            },
         }),
         ...(keyPriceSnapshotWrite !== null
            ? [keyPriceSnapshotWrite as any]
            : []),
      ]);
      try {
         const { evaluatePriceAlertsForMovement } =
            await import('../alerts/alert.service');
         await evaluatePriceAlertsForMovement({
            creatorId,
            previousPrice: existing.currentPrice.toString(),
            currentPrice: price.toString(),
            ledger_sequence: ledger,
         });
      } catch (error) {
         // Price history is the source of truth; alert delivery is best-effort.
         logger.warn(
            { creator_id: creatorId, error: (error as Error).message },
            'price-snapshot: alert evaluation failed'
         );
      }
      logger.debug(
         {
            creator_id: creatorId,
            new_price: price.toString(),
            previous_price: existing.currentPrice.toString(),
            supply: supply.toString(),
            direction,
            ledger: ledger ?? null,
            ingested_at: new Date().toISOString(),
         },
         'price-snapshot: written'
      );
      try {
         const { invalidateKeyTwapCache } =
            await import('../keys/key-twap-window.service');
         await invalidateKeyTwapCache(creatorId);
      } catch {
         // Non-critical cache invalidation failure
      }
      // Issue #1012: evaluate price alerts after the price write commits.
      // Failure here must not roll back a trade (docs/indexer/PRICE_ALERTS.md).
      try {
         await evaluatePriceAlertsForMovement({
            creatorId,
            previousPrice: existing.currentPrice.toString(),
            currentPrice: price.toString(),
            ledger_sequence: ledger,
         });
      } catch (alertErr) {
         logger.error(
            { err: alertErr, creatorId },
            'price-snapshot: alert evaluation failed'
         );
      }
   } catch (err) {
      logger.error({ err, creatorId }, 'price-snapshot: failed to upsert');
      throw err;
   }
}
