import { IndexerChainEvent } from '../../../../utils/indexer-event-processor.utils';
import { processSubscriptionCreatedEvent } from '../../../keys/subscription-status.service';
import { DomainEventHandler } from '../types';

function byEventTypes(types: readonly string[]) {
   const set = new Set(types);
   return (events: IndexerChainEvent[]) =>
      events.filter(event => set.has(event.eventType));
}

export const keysHandlers: DomainEventHandler[] = [
   {
      id: 'fee-schedule',
      domain: 'keys',
      priority: 10,
      selectEvents: byEventTypes(['fee_schedule_set', 'FEE_SCHEDULE_SET']),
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
   },
   {
      id: 'launch-cap-config',
      domain: 'keys',
      priority: 20,
      selectEvents: byEventTypes(['launch_cap_set', 'LAUNCH_CAP_SET']),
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
   },
   {
      id: 'launch-buy',
      domain: 'keys',
      priority: 30,
      selectEvents: byEventTypes(['launch_buy', 'LAUNCH_BUY']),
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
   },
   {
      id: 'key-snapshot',
      domain: 'keys',
      priority: 200,
      selectEvents: byEventTypes(['SNAPSHOT_TAKEN', 'SnapshotTaken']),
      handle: async events => {
         const { processSnapshotTakenEvents } =
            await import('../../key-snapshot-indexer.service');
         await processSnapshotTakenEvents(events);
      },
   },
   {
      id: 'key-depth',
      domain: 'keys',
      priority: 210,
      selectEvents: byEventTypes(['DEPTH_UPDATED', 'DepthUpdated']),
      handle: async events => {
         const { processDepthUpdatedEvents } =
            await import('../../key-depth-indexer.service');
         await processDepthUpdatedEvents(events);
      },
   },
   {
      id: 'key-leaderboard',
      domain: 'keys',
      priority: 220,
      selectEvents: byEventTypes(['LEADERBOARD_UPDATED', 'LeaderboardUpdated']),
      handle: async events => {
         const { processLeaderboardUpdatedEvents } =
            await import('../../key-leaderboard-indexer.service');
         await processLeaderboardUpdatedEvents(events);
      },
   },
   {
      id: 'whitelist',
      domain: 'keys',
      priority: 230,
      selectEvents: byEventTypes([
         'WalletWhitelisted',
         'WALLET_WHITELISTED',
         'WHITELIST_ADDED',
         'WalletRemovedFromWhitelist',
         'WALLET_REMOVED_FROM_WHITELIST',
         'WHITELIST_REMOVED',
      ]),
      handle: async events => {
         const { processWhitelistEvents } =
            await import('../../whitelist-indexer.service');
         await processWhitelistEvents(events);
      },
   },
   {
      id: 'subscription',
      domain: 'keys',
      priority: 260,
      selectEvents: byEventTypes([
         'SubscriptionCreated',
         'SUBSCRIPTION_CREATED',
      ]),
      handle: async events => {
         for (const event of events) {
            await processSubscriptionCreatedEvent(
               event as Record<string, unknown>
            );
         }
      },
   },
   {
      id: 'balance-checkpoint',
      domain: 'keys',
      priority: 300,
      selectEvents: async events => {
         const { isBalanceChangeEvent } =
            await import('../../balance-checkpoint-indexer.service');
         return events.filter(isBalanceChangeEvent);
      },
      handle: async events => {
         const { processBalanceChangeEvents } =
            await import('../../balance-checkpoint-indexer.service');
         await processBalanceChangeEvents(events);
      },
   },
   {
      id: 'curve-update',
      domain: 'keys',
      priority: 310,
      selectEvents: async events => {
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
   },
   {
      id: 'milestone-claim',
      domain: 'keys',
      priority: 340,
      selectEvents: async events => {
         const { MILESTONE_REWARD_CLAIMED_EVENT_TYPES } =
            await import('../../milestone-claim-indexer.service');
         return events.filter(event =>
            MILESTONE_REWARD_CLAIMED_EVENT_TYPES.has(event.eventType)
         );
      },
      handle: async events => {
         const { processMilestoneRewardClaimedEvents } =
            await import('../../milestone-claim-indexer.service');
         await processMilestoneRewardClaimedEvents(events);
      },
   },
   {
      id: 'key-retirement',
      domain: 'keys',
      priority: 350,
      selectEvents: async events => {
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
   },
   {
      id: 'key-launch-auction',
      domain: 'keys',
      priority: 360,
      selectEvents: async events => {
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
   },
   {
      id: 'dutch-auction',
      domain: 'keys',
      priority: 370,
      selectEvents: async events => {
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
   },
   {
      id: 'sell-block',
      domain: 'keys',
      priority: 380,
      selectEvents: async events => {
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
   },
   {
      id: 'commit-reveal-launch',
      domain: 'keys',
      priority: 390,
      selectEvents: async events => {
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
   },
   {
      id: 'pass-event',
      domain: 'keys',
      priority: 400,
      selectEvents: async events => {
         const { PASS_EVENT_TYPES } =
            await import('../../pass-event-indexer.service');
         return events.filter(event => PASS_EVENT_TYPES.has(event.eventType));
      },
      handle: async events => {
         const { processPassEvents } =
            await import('../../pass-event-indexer.service');
         await processPassEvents(events);
      },
   },
   {
      id: 'price-ceiling',
      domain: 'keys',
      priority: 600,
      selectEvents: async events => {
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
   },
];
