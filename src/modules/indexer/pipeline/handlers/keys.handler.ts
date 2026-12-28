import type { IndexerHandlerRegistry } from '../types';

export function registerKeysHandlers(registry: IndexerHandlerRegistry): void {
   registry.registerPredicate({
      id: 'keys:fee-schedule',
      domain: 'keys',
      order: 10,
      eventTypes: ['fee_schedule_set', 'FEE_SCHEDULE_SET'],
      matches: event =>
         ['fee_schedule_set', 'FEE_SCHEDULE_SET'].includes(event.eventType),
      handle: async events => {
         const { upsertFeeSchedule } =
            await import('../../../keys/fee-schedule.service');
         for (const event of events) {
            const data = event as any;
            if (
               typeof data.keyId !== 'string' ||
               !Number.isInteger(Number(data.startBps)) ||
               !Number.isInteger(Number(data.floorBps)) ||
               !Number.isInteger(Number(data.decayLedgers)) ||
               !Number.isInteger(Number(data.ledger))
            ) {
               continue;
            }
            await upsertFeeSchedule({
               keyId: data.keyId,
               startBps: Number(data.startBps),
               floorBps: Number(data.floorBps),
               decayLedgers: Number(data.decayLedgers),
               startLedger: Number(data.ledger),
            });
         }
      },
   });

   registry.registerPredicate({
      id: 'keys:launch-cap-set',
      domain: 'keys',
      order: 20,
      eventTypes: ['launch_cap_set', 'LAUNCH_CAP_SET'],
      matches: event =>
         ['launch_cap_set', 'LAUNCH_CAP_SET'].includes(event.eventType),
      handle: async events => {
         const { upsertLaunchCapConfig } =
            await import('../../../keys/launch-cap.service');
         for (const event of events) {
            const data = event as any;
            if (typeof data.keyId !== 'string') continue;
            if (
               !Number.isInteger(Number(data.startLedger)) ||
               !Number.isInteger(Number(data.endLedger))
            ) {
               continue;
            }
            try {
               await upsertLaunchCapConfig({
                  keyId: data.keyId,
                  startLedger: Number(data.startLedger),
                  endLedger: Number(data.endLedger),
                  startCap: BigInt(data.startCap ?? 0),
                  endCap: BigInt(data.endCap ?? 0),
                  exemptWallets: Array.isArray(data.exemptWallets)
                     ? data.exemptWallets.map(String)
                     : [],
               });
            } catch {
               /* malformed event ignored */
            }
         }
      },
   });

   registry.registerPredicate({
      id: 'keys:launch-buy',
      domain: 'keys',
      order: 30,
      eventTypes: ['launch_buy', 'LAUNCH_BUY'],
      matches: event => ['launch_buy', 'LAUNCH_BUY'].includes(event.eventType),
      handle: async events => {
         const { recordLaunchPurchase } =
            await import('../../../keys/launch-cap.service');
         for (const event of events) {
            const data = event as any;
            if (
               typeof data.id !== 'string' ||
               typeof data.keyId !== 'string' ||
               typeof data.wallet !== 'string'
            ) {
               continue;
            }
            if (!Number.isInteger(Number(data.ledger))) continue;
            try {
               await recordLaunchPurchase({
                  id: data.id,
                  keyId: data.keyId,
                  wallet: data.wallet,
                  amount: BigInt(data.amount ?? 0),
                  ledger: Number(data.ledger),
               });
            } catch {
               /* malformed event ignored */
            }
         }
      },
   });

   registry.registerPredicate({
      id: 'keys:snapshot',
      domain: 'keys',
      order: 200,
      eventTypes: ['SNAPSHOT_TAKEN', 'SnapshotTaken'],
      matches: event =>
         event.eventType === 'SNAPSHOT_TAKEN' ||
         event.eventType === 'SnapshotTaken',
      handle: async events => {
         const { processSnapshotTakenEvents } =
            await import('../../key-snapshot-indexer.service');
         await processSnapshotTakenEvents(events);
      },
   });

   registry.registerPredicate({
      id: 'keys:depth',
      domain: 'keys',
      order: 210,
      eventTypes: ['DEPTH_UPDATED', 'DepthUpdated'],
      matches: event =>
         event.eventType === 'DEPTH_UPDATED' ||
         event.eventType === 'DepthUpdated',
      handle: async events => {
         const { processDepthUpdatedEvents } =
            await import('../../key-depth-indexer.service');
         await processDepthUpdatedEvents(events);
      },
   });

   registry.registerPredicate({
      id: 'keys:leaderboard',
      domain: 'keys',
      order: 220,
      eventTypes: ['LEADERBOARD_UPDATED', 'LeaderboardUpdated'],
      matches: event =>
         ['LEADERBOARD_UPDATED', 'LeaderboardUpdated'].includes(
            event.eventType
         ),
      handle: async events => {
         const { processLeaderboardUpdatedEvents } =
            await import('../../key-leaderboard-indexer.service');
         await processLeaderboardUpdatedEvents(events);
      },
   });

   registry.register({
      id: 'keys:curve-update',
      domain: 'keys',
      order: 310,
      select: async events => {
         const { CURVE_UPDATE_EVENT_TYPES } =
            await import('../../curve-update-indexer.service');
         return events.filter(event =>
            CURVE_UPDATE_EVENT_TYPES.has(event.eventType)
         );
      },
      handle: async events => {
         const { processCurveUpdateEvents } =
            await import('../../curve-update-indexer.service');
         await processCurveUpdateEvents(events);
      },
   });

   registry.register({
      id: 'keys:payment-asset',
      domain: 'keys',
      order: 320,
      select: async events => {
         const { isPaymentAssetEvent } =
            await import('../../payment-asset-indexer.service');
         return events.filter(isPaymentAssetEvent);
      },
      handle: async events => {
         const { processPaymentAssetEvents } =
            await import('../../payment-asset-indexer.service');
         await processPaymentAssetEvents(events);
      },
   });

   registry.register({
      id: 'keys:retirement',
      domain: 'keys',
      order: 350,
      select: async events => {
         const { KEY_RETIREMENT_EVENT_TYPES } =
            await import('../../key-retirement-indexer.service');
         return events.filter(event =>
            KEY_RETIREMENT_EVENT_TYPES.has(event.eventType)
         );
      },
      handle: async events => {
         const { processKeyRetirementEvents } =
            await import('../../key-retirement-indexer.service');
         await processKeyRetirementEvents(events);
      },
   });

   registry.register({
      id: 'keys:launch-auction',
      domain: 'keys',
      order: 360,
      select: async events => {
         const { KEY_LAUNCH_AUCTION_EVENT_TYPES } =
            await import('../../key-launch-auction-indexer.service');
         return events.filter(event =>
            KEY_LAUNCH_AUCTION_EVENT_TYPES.has(event.eventType)
         );
      },
      handle: async events => {
         const { processKeyLaunchAuctionEvents } =
            await import('../../key-launch-auction-indexer.service');
         await processKeyLaunchAuctionEvents(events);
      },
   });

   registry.register({
      id: 'keys:dutch-auction',
      domain: 'keys',
      order: 370,
      select: async events => {
         const { DUTCH_AUCTION_EVENT_TYPES } =
            await import('../../dutch-auction-indexer.service');
         return events.filter(event =>
            DUTCH_AUCTION_EVENT_TYPES.has(event.eventType)
         );
      },
      handle: async events => {
         const { processDutchAuctionEvents } =
            await import('../../dutch-auction-indexer.service');
         await processDutchAuctionEvents(events);
      },
   });

   registry.register({
      id: 'keys:sell-block',
      domain: 'keys',
      order: 380,
      select: async events => {
         const { SELL_BLOCK_EVENT_TYPES } =
            await import('../../sell-block-indexer.service');
         return events.filter(event =>
            SELL_BLOCK_EVENT_TYPES.has(event.eventType)
         );
      },
      handle: async events => {
         const { processSellBlockEvents } =
            await import('../../sell-block-indexer.service');
         await processSellBlockEvents(events);
      },
   });

   registry.register({
      id: 'keys:commit-reveal-launch',
      domain: 'keys',
      order: 390,
      select: async events => {
         const { COMMIT_REVEAL_LAUNCH_EVENT_TYPES } =
            await import('../../commit-reveal-launch-indexer.service');
         return events.filter(event =>
            COMMIT_REVEAL_LAUNCH_EVENT_TYPES.has(event.eventType)
         );
      },
      handle: async events => {
         const { processCommitRevealLaunchEvents } =
            await import('../../commit-reveal-launch-indexer.service');
         await processCommitRevealLaunchEvents(events);
      },
   });

   registry.register({
      id: 'keys:pass',
      domain: 'keys',
      order: 400,
      select: async events => {
         const { PASS_EVENT_TYPES } =
            await import('../../pass-event-indexer.service');
         return events.filter(event => PASS_EVENT_TYPES.has(event.eventType));
      },
      handle: async events => {
         const { processPassEvents } =
            await import('../../pass-event-indexer.service');
         await processPassEvents(events);
      },
   });

   registry.register({
      id: 'keys:price-ceiling',
      domain: 'keys',
      order: 600,
      select: async events => {
         const { PRICE_CEILING_EVENT_TYPES } =
            await import('../../price-ceiling-indexer.service');
         return events.filter(event =>
            PRICE_CEILING_EVENT_TYPES.has(event.eventType)
         );
      },
      handle: async events => {
         const { processPriceCeilingEvents } =
            await import('../../price-ceiling-indexer.service');
         await processPriceCeilingEvents(events);
      },
   });
}
