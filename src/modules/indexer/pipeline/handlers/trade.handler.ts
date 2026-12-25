import { prisma } from '../../../../utils/prisma.utils';
import { logger } from '../../../../utils/logger.utils';
import {
   processIndexerChainEvents,
   type IndexerChainEvent,
} from '../../../../utils/indexer-event-processor.utils';
import { logSellTransactionConfirmed } from '../../../../utils/sell-transaction-logger.utils';
import {
   recordKeyPurchase,
   recordKeySale,
   updateOwnership,
} from '../../../ownership/ownership.service';
import { upsertPriceSnapshot } from '../../price-snapshot.service';
import { persistCirculatingSupply } from '../../persist-circulating-supply.service';
import { invalidateVolumeLeaderboardCache } from '../../../creators/creator-leaderboard-volume.service';
import { recordTradeReferralReward } from '../../../referrals/referrals.service';
import { invalidateCreatorPortfolioStatsCache } from '../../../creators/creator-portfolio.service';
import { invalidateActivityFeedCache } from '../../../activity/activity-feed.service';
import {
   processVolumeDiscountTierEvents,
   VOLUME_DISCOUNT_EVENT_TYPES,
} from '../../volume-discount-tier-indexer.service';
import { invalidateTraderDiscountCache } from '../../../traders/trader-discount.service';
import { broadcastSwapPrice } from '../../../price-stream/price-stream.gateway';
import {
   SWAP_EVENT_TYPES,
   processAtomicSwapEvent,
} from '../../atomic-swap-indexer.service';
import {
   processGateConfigEvents,
   GATE_CONFIG_UPDATED_EVENT_TYPES,
} from '../../key-gate-config-indexer.service';
import { checkpointEventBatch } from '../checkpoint.stage';
import type { IndexerHandlerRegistry } from '../types';

export interface TradeEventProcessingOptions {
   /**
    * Advance the shared ledger cursor after processing the batch.
    * Defaults to true so direct callers keep the original behavior; the
    * pipeline dispatcher (`processIndexerEvents`) sets it to false and
    * advances the cursor once over the whole mixed batch instead.
    */
   advanceCursor?: boolean;
}

export const TRADE_EVENT_TYPES = ['KEY_BOUGHT', 'KEY_SOLD'] as const;

export function isTradeEvent(event: IndexerChainEvent): boolean {
   return event.eventType === 'KEY_BOUGHT' || event.eventType === 'KEY_SOLD';
}

/**
 * Processes a batch of on-chain trade events (KEY_BOUGHT or KEY_SOLD).
 *
 * - Deduplicates the events based on txHash and eventIndex.
 * - Parses and validates each event.
 * - Creates an Activity record (representing the trade).
 * - Updates the KeyOwnership read model.
 * - Recomputes circulating supply from the activity log.
 * - Upserts the CreatorPriceSnapshot read model and appends a
 *   CreatorPriceHistory row (price, post-trade supply, direction) in the
 *   same transaction, for TWAP calculations and historical price charts (#893).
 * - Writes a checkpoint record of the highest ledger processed.
 */
export async function processTradeEvents(
   events: IndexerChainEvent[],
   options: TradeEventProcessingOptions = {}
): Promise<void> {
   const { advanceCursor = true } = options;

   await processIndexerChainEvents(events, async event => {
      if (event.eventType === 'CREATOR_REGISTERED') {
         if (typeof event.actor === 'string' && event.actor.length > 0) {
            await invalidateCreatorPortfolioStatsCache(event.actor);
         }
         return;
      }

      if (
         event.eventType === 'BundleExecuted' ||
         event.eventType === 'BUNDLE_EXECUTED'
      ) {
         const { processBundleTradeEvent } =
            await import('../../bundle-trade-indexer.service');
         await processBundleTradeEvent(event as any, prisma);
         return;
      }

      if (VOLUME_DISCOUNT_EVENT_TYPES.has(event.eventType)) {
         await processVolumeDiscountTierEvents([event]);
         return;
      }

      if (SWAP_EVENT_TYPES.has(event.eventType)) {
         await processAtomicSwapEvent(event as any, prisma);
         return;
      }

      if (GATE_CONFIG_UPDATED_EVENT_TYPES.includes(event.eventType)) {
         await processGateConfigEvents([event]);
         return;
      }

      // Validate event type
      if (event.eventType !== 'KEY_BOUGHT' && event.eventType !== 'KEY_SOLD') {
         return;
      }

      // Check required fields. Skip with a warn-level log if any is missing.
      const requiredFields = [
         'creatorId',
         'actor',
         'amount',
         'price',
         'feePaid',
         'tradeAt',
         'ledger',
      ];
      for (const field of requiredFields) {
         if (
            event[field] === undefined ||
            event[field] === null ||
            event[field] === ''
         ) {
            logger.warn(
               {
                  eventId: `${event.txHash}:${event.eventIndex}`,
                  missingField: field,
               },
               'Skipping trade event due to missing required field'
            );
            return;
         }
      }

      const { creatorId, actor, amount, price, feePaid, tradeAt, ledger } =
         event;
      const tradeQty = Number(amount);
      let pricePerKeyXlm = 0;
      let pricePerKeyStroops = 0n;
      try {
         pricePerKeyStroops = BigInt(price as any);
         pricePerKeyXlm = Number(pricePerKeyStroops) / 10_000_000;
      } catch {
         pricePerKeyXlm = Number(price as any);
         if (Number.isFinite(pricePerKeyXlm) && pricePerKeyXlm >= 0) {
            pricePerKeyStroops = BigInt(Math.round(pricePerKeyXlm * 10_000_000));
         }
      }
      if (!Number.isFinite(pricePerKeyXlm) || pricePerKeyXlm < 0) {
         pricePerKeyXlm = 0;
         pricePerKeyStroops = 0n;
      }
      const tradeQtyMicro = (() => {
         if (!Number.isFinite(tradeQty) || tradeQty <= 0) return 0n;
         return BigInt(Math.round(tradeQty * 1_000_000));
      })();
      const tradeValueStroops =
         (pricePerKeyStroops * tradeQtyMicro) / 1_000_000n;
      // payment_asset is optional — absent events default to 'XLM' (#934).
      const paymentAsset: string =
         typeof event.paymentAsset === 'string' &&
         event.paymentAsset.trim() !== ''
            ? event.paymentAsset.trim().toUpperCase()
            : 'XLM';

      // Run referral bookkeeping before the non-transactional trade writes so
      // a failure can abort this event and let the indexer retry it.
      // Rewards are now paid on EVERY trade by a referred wallet.
      try {
         await recordTradeReferralReward({
            refereeAddress: actor,
            keyId: creatorId,
            tradeValueStroops,
            txHash: event.txHash,
            eventIndex: event.eventIndex,
            tradeAt: new Date(tradeAt),
         });
      } catch (error) {
         logger.warn(
            {
               eventId: `${event.txHash}:${event.eventIndex}`,
               error,
            },
            'Failed to record referral trade reward'
         );
         throw error;
      }
      // 1. Create corresponding Activity record
      await prisma.activity.create({
         data: {
            type: event.eventType as any,
            actor,
            creatorId,
            payload: {
               amount: Number(amount),
               price_at_trade: price.toString(),
               fee_paid: feePaid.toString(),
               ledger_sequence: Number(ledger),
               payment_asset: paymentAsset,
            },
            createdAt: new Date(tradeAt),
         },
      });

      // Invalidate the volume leaderboard cache so it reflects this trade
      // instead of waiting out the full TTL (#785).
      await invalidateVolumeLeaderboardCache();

      // Invalidate the platform activity feed's cached first page (#936) so
      // this new KEY_BOUGHT ("investment") activity shows up promptly.
      await invalidateActivityFeedCache();

      // Invalidate trader's 30d volume discount cache so subsequent lookups reflect the new trade (#1030).
      await invalidateTraderDiscountCache(actor);

      // 2. Ownership read model (#897):
      if (event.eventType === 'KEY_BOUGHT') {
         const updatedOwnership = await recordKeyPurchase(
            actor,
            creatorId,
            tradeQty,
            pricePerKeyXlm,
            new Date(tradeAt)
         );
         const { recordBalanceCheckpoint } =
            await import('../../balance-checkpoint-indexer.service');
         await recordBalanceCheckpoint({
            holder: actor,
            keyId: creatorId,
            ledger: Number(ledger),
            balance: Number(updatedOwnership.balance),
            timestamp: new Date(tradeAt),
         });
      } else {
         let updatedOwnership: { balance: unknown };
         try {
            updatedOwnership = await recordKeySale(
               actor,
               creatorId,
               tradeQty,
               pricePerKeyXlm,
               new Date(tradeAt)
            );
         } catch {
            const balanceChange = -tradeQty;
            updatedOwnership = await updateOwnership(
               actor,
               creatorId,
               balanceChange,
               {
                  event_type: 'sell',
                  ledger_sequence: Number(ledger),
                  occurredAt: new Date(tradeAt),
               }
            );
         }
         const { recordBalanceCheckpoint } =
            await import('../../balance-checkpoint-indexer.service');
         await recordBalanceCheckpoint({
            holder: actor,
            keyId: creatorId,
            ledger: Number(ledger),
            balance: Number(updatedOwnership.balance),
            timestamp: new Date(tradeAt),
         });
      }

      // 3. Recompute circulating supply first so the price snapshot/history
      // row records the supply *after* this trade (#893).
      const supplyAfterTrade = await persistCirculatingSupply(creatorId);

      // Holder balances just changed, so drop the cached content-gate
      // access checks for this key rather than waiting out the 30s TTL
      // (#1137).
      const { invalidateContentAccessCache } =
         await import('../../../content-access/content-access.service');
      await invalidateContentAccessCache(creatorId);

      // 4. upsertPriceSnapshot — records the price snapshot atomically with
      // the post-trade supply and trade direction, for TWAP and historical
      // price charts (#893).
      await upsertPriceSnapshot({
         creatorId,
         price: BigInt(price),
         tradeAt: new Date(tradeAt),
         ledger: Number(ledger),
         supply: BigInt(supplyAfterTrade),
         direction: event.eventType === 'KEY_BOUGHT' ? 'BUY' : 'SELL',
      });

      broadcastSwapPrice({
         key_id: creatorId,
         price: pricePerKeyXlm.toString(),
         amount: String(amount),
         direction: event.eventType === 'KEY_BOUGHT' ? 'buy' : 'sell',
         timestamp: new Date(tradeAt).toISOString(),
      });

      // 5. Emit a structured log for confirmed sells, mirroring buy-side logging.
      if (event.eventType === 'KEY_SOLD') {
         const [creatorProfile, supplyAggregate] = await Promise.all([
            prisma.creatorProfile.findUnique({
               where: { id: creatorId },
               select: {
                  user: {
                     select: { stellarWallet: { select: { address: true } } },
                  },
               },
            }),
            prisma.keyOwnership.aggregate({
               where: { creatorId },
               _sum: { balance: true },
            }),
         ]);

         logSellTransactionConfirmed({
            sellerWallet: actor,
            creatorWallet: creatorProfile?.user?.stellarWallet?.address ?? '',
            keyAmount: Number(amount),
            xlmReceivedStroops: BigInt(price),
            newSupply: Number(supplyAggregate._sum.balance ?? 0),
            txHash: event.txHash,
            confirmedAt: new Date(tradeAt),
         });
      }
   });

   if (!advanceCursor) {
      return;
   }

   await checkpointEventBatch(events);
}

/**
 * Processes a batch of on-chain KeySunsetFlagged events (#931).
 */
export async function processSunsetFlaggedEvents(
   events: IndexerChainEvent[]
): Promise<void> {
   await processIndexerChainEvents(events, async event => {
      if (event.eventType !== 'KEY_SUNSET_FLAGGED') {
         return;
      }

      const requiredFields = ['creatorId', 'ledger'];
      for (const field of requiredFields) {
         if (
            event[field] === undefined ||
            event[field] === null ||
            event[field] === ''
         ) {
            logger.warn(
               {
                  eventId: `${event.txHash}:${event.eventIndex}`,
                  missingField: field,
               },
               'Skipping KEY_SUNSET_FLAGGED event due to missing required field'
            );
            return;
         }
      }

      const creatorId = String(event.creatorId);
      const flaggedAt = event.flaggedAt
         ? new Date(String(event.flaggedAt))
         : new Date();

      const profile = await prisma.creatorProfile.findFirst({
         where: { OR: [{ id: creatorId }, { handle: creatorId }] },
         select: { id: true, sunsetFlaggedAt: true },
      });

      if (!profile) {
         logger.warn(
            {
               eventId: `${event.txHash}:${event.eventIndex}`,
               creatorId,
            },
            'KEY_SUNSET_FLAGGED event references unknown creator; skipping'
         );
         return;
      }

      if (profile.sunsetFlaggedAt !== null) {
         logger.info(
            {
               eventId: `${event.txHash}:${event.eventIndex}`,
               creatorId: profile.id,
               sunsetFlaggedAt: profile.sunsetFlaggedAt.toISOString(),
            },
            'KEY_SUNSET_FLAGGED already recorded; skipping duplicate event'
         );
         return;
      }

      await prisma.$transaction([
         prisma.creatorProfile.update({
            where: { id: profile.id },
            data: { sunsetFlaggedAt: flaggedAt },
         }),
         prisma.activity.create({
            data: {
               type: 'KEY_SUNSET_FLAGGED' as any,
               actor: creatorId,
               creatorId: profile.id,
               payload: {
                  ledger_sequence: Number(event.ledger),
                  flagged_at: flaggedAt.toISOString(),
               },
               createdAt: flaggedAt,
            },
         }),
      ]);

      logger.info(
         {
            creatorId: profile.id,
            sunsetFlaggedAt: flaggedAt.toISOString(),
            ledger: event.ledger,
            txHash: event.txHash,
         },
         'KEY_SUNSET_FLAGGED event processed; creator profile stamped'
      );
   });
}

export function registerTradeHandlers(registry: IndexerHandlerRegistry): void {
   registry.registerPredicate({
      id: 'trade:fee-lock',
      domain: 'trade',
      order: 130,
      eventTypes: TRADE_EVENT_TYPES,
      matches: isTradeEvent,
      handle: async events => {
         const tradedKeys = new Set(
            events
               .map(event => event.creatorId)
               .filter((id): id is string => typeof id === 'string')
         );
         if (tradedKeys.size === 0) return;
         const { lockFeeSchedule } =
            await import('../../../keys/fee-schedule.service');
         for (const keyId of tradedKeys) {
            await lockFeeSchedule(keyId);
         }
      },
   });

   registry.registerPredicate({
      id: 'trade:events',
      domain: 'trade',
      order: 410,
      eventTypes: TRADE_EVENT_TYPES,
      matches: isTradeEvent,
      handle: async events => {
         await processTradeEvents(events, { advanceCursor: false });
      },
   });
}
