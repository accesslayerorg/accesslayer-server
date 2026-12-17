import { IndexerChainEvent } from '../../../../utils/indexer-event-processor.utils';
import {
   processSocialMetadataEvents,
   SOCIAL_METADATA_UPDATED_EVENT_TYPE,
} from '../../social-metadata-indexer.service';
import { DomainEventHandler } from '../types';

function byEventTypes(types: readonly string[]) {
   const set = new Set(types);
   return (events: IndexerChainEvent[]) =>
      events.filter(event => set.has(event.eventType));
}

const CAMPAIGN_EVENT_TYPES = new Set([
   'CampaignCreated',
   'CAMPAIGN_CREATED',
   'campaign_created',
   'WalletQualified',
   'WALLET_QUALIFIED',
   'wallet_qualified',
   'RewardClaimed',
   'REWARD_CLAIMED',
   'reward_claimed',
   'camp_new',
   'qual',
   'claim',
]);

const MARKETPLACE_EVENT_TYPES = new Set([
   'marketplaceapproved',
   'marketplacerevoked',
   'royaltyenforcementset',
]);

export const marketSocialRewardsHandlers: DomainEventHandler[] = [
   {
      id: 'spotlight-bid',
      domain: 'market',
      priority: 170,
      selectEvents: byEventTypes([
         'SpotlightBidPlaced',
         'SPOTLIGHT_BID_PLACED',
         'SpotlightAwarded',
         'SPOTLIGHT_AWARDED',
      ]),
      handle: async events => {
         const { processSpotlightBidEvents } =
            await import('../../spotlight-bid-indexer.service');
         await processSpotlightBidEvents(events);
      },
   },
   {
      id: 'social-metadata',
      domain: 'social',
      priority: 180,
      selectEvents: byEventTypes([SOCIAL_METADATA_UPDATED_EVENT_TYPE]),
      handle: async events => {
         await processSocialMetadataEvents(events);
      },
   },
   {
      id: 'twap',
      domain: 'pricing',
      priority: 190,
      selectEvents: byEventTypes(['TWAP_UPDATED', 'TWAPUpdated']),
      handle: async events => {
         const { processTwapUpdatedEvents } =
            await import('../../twap-indexer.service');
         await processTwapUpdatedEvents(events);
      },
   },
   {
      id: 'dividend',
      domain: 'rewards',
      priority: 420,
      selectEvents: byEventTypes([
         'DividendSnapshotCreated',
         'DIVIDEND_SNAPSHOT_CREATED',
         'DIVIDEND_DISTRIBUTED',
         'DividendClaimed',
         'DIVIDEND_CLAIMED',
      ]),
      handle: async events => {
         const { processDividendEvents } =
            await import('../../dividend-indexer.service');
         await processDividendEvents(events, { advanceCursor: false });
      },
   },
   {
      id: 'revenue-share',
      domain: 'rewards',
      priority: 430,
      selectEvents: byEventTypes([
         'RevenueDistributed',
         'REVENUE_DISTRIBUTED',
         'RevenueShareClaimed',
         'REVENUE_SHARE_CLAIMED',
      ]),
      handle: async events => {
         const { processRevenueShareEvents } =
            await import('../../revenue-share-indexer.service');
         await processRevenueShareEvents(events);
      },
   },
   {
      id: 'lp',
      domain: 'market',
      priority: 440,
      selectEvents: async events => {
         const { isLpEventType } = await import('../../lp-indexer.service');
         return events.filter(event => isLpEventType(event.eventType));
      },
      handle: async events => {
         const { processLpEvents } = await import('../../lp-indexer.service');
         await processLpEvents(events);
      },
   },
   {
      id: 'co-creator',
      domain: 'social',
      priority: 450,
      selectEvents: byEventTypes([
         'CO_CREATOR_ADDED',
         'CoCreatorAdded',
         'CO_CREATOR_SET',
         'CoCreatorSet',
         'co_set',
         'CO_CREATOR_REMOVED',
         'CoCreatorRemoved',
         'cc_rm',
      ]),
      handle: async events => {
         const { processCoCreatorEvents } =
            await import('../../co-creator-indexer.service');
         await processCoCreatorEvents(events);
      },
   },
   {
      id: 'reserve',
      domain: 'treasury',
      priority: 460,
      selectEvents: byEventTypes([
         'RESERVE_ACCRUED',
         'ReserveAccrued',
         'RESERVE_DEPLOYED',
         'ReserveDeployed',
      ]),
      handle: async events => {
         const { processReserveEvents } =
            await import('../../reserve-indexer.service');
         await processReserveEvents(events);
      },
   },
   {
      id: 'tip',
      domain: 'social',
      priority: 470,
      selectEvents: byEventTypes(['TIP_SENT', 'TipSent', 'tip']),
      handle: async events => {
         const { processTipEvents } = await import('../../tip-indexer.service');
         await processTipEvents(events);
      },
   },
   {
      id: 'treasury',
      domain: 'treasury',
      priority: 480,
      selectEvents: async events => {
         const { TREASURY_EVENT_TYPES } =
            await import('../../treasury-indexer.service');
         return events.filter(event =>
            TREASURY_EVENT_TYPES.has(event.eventType)
         );
      },
      handle: async events => {
         const { processTreasuryEvents } =
            await import('../../treasury-indexer.service');
         await processTreasuryEvents(events);
      },
   },
   {
      id: 'early-incentive',
      domain: 'rewards',
      priority: 490,
      selectEvents: async events => {
         const { EARLY_SLOT_FILLED_EVENT_TYPES } =
            await import('../../early-incentive-indexer.service');
         return events.filter(event =>
            EARLY_SLOT_FILLED_EVENT_TYPES.has(event.eventType)
         );
      },
      handle: async events => {
         const { processEarlySlotFilledEvents } =
            await import('../../early-incentive-indexer.service');
         await processEarlySlotFilledEvents(events);
      },
   },
   {
      id: 'issuer-verification',
      domain: 'social',
      priority: 500,
      selectEvents: async events => {
         const { ISSUER_VERIFICATION_EVENT_TYPES } =
            await import('../../issuer-verification-indexer.service');
         return events.filter(event =>
            ISSUER_VERIFICATION_EVENT_TYPES.has(event.eventType)
         );
      },
      handle: async events => {
         const { processIssuerVerificationEvents } =
            await import('../../issuer-verification-indexer.service');
         await processIssuerVerificationEvents(events);
      },
   },
   {
      id: 'health-score',
      domain: 'social',
      priority: 510,
      selectEvents: async events => {
         const { HEALTH_SCORE_UPDATED_EVENT_TYPES } =
            await import('../../health-score-indexer.service');
         return events.filter(event =>
            HEALTH_SCORE_UPDATED_EVENT_TYPES.has(event.eventType)
         );
      },
      handle: async events => {
         const { processHealthScoreEvents } =
            await import('../../health-score-indexer.service');
         await processHealthScoreEvents(events);
      },
   },
   {
      id: 'badge-minted',
      domain: 'rewards',
      priority: 520,
      selectEvents: async events => {
         const { BADGE_MINTED_EVENT_TYPES } =
            await import('../../badge-minted-indexer.service');
         return events.filter(event =>
            BADGE_MINTED_EVENT_TYPES.has(event.eventType)
         );
      },
      handle: async events => {
         const { processBadgeMintedEvents } =
            await import('../../badge-minted-indexer.service');
         await processBadgeMintedEvents(events);
      },
   },
   {
      id: 'staking-epoch',
      domain: 'rewards',
      priority: 530,
      selectEvents: async events => {
         const { STAKING_EPOCH_EVENT_TYPES } =
            await import('../../staking-epoch-indexer.service');
         return events.filter(event =>
            STAKING_EPOCH_EVENT_TYPES.has(event.eventType)
         );
      },
      handle: async events => {
         const { processStakingEpochEvents } =
            await import('../../staking-epoch-indexer.service');
         await processStakingEpochEvents(events);
      },
   },
   {
      id: 'campaign',
      domain: 'rewards',
      priority: 540,
      selectEvents: events =>
         events.filter(
            event =>
               CAMPAIGN_EVENT_TYPES.has(event.eventType) &&
               (event.campaignId !== undefined ||
                  event.campaign_id !== undefined)
         ),
      handle: async events => {
         const { processCampaignEvents } =
            await import('../../campaign-indexer.service');
         await processCampaignEvents(events);
      },
   },
   {
      id: 'marketplace',
      domain: 'market',
      priority: 580,
      selectEvents: events =>
         events.filter(event =>
            MARKETPLACE_EVENT_TYPES.has(
               event.eventType.replace(/[^a-z]/gi, '').toLowerCase()
            )
         ),
      handle: async events => {
         const { processMarketplaceEvents } =
            await import('../../marketplace-indexer.service');
         await processMarketplaceEvents(events);
      },
   },
   {
      id: 'airdrop',
      domain: 'rewards',
      priority: 590,
      selectEvents: byEventTypes([
         'airdrop_claimed',
         'AirdropClaimed',
         'AIRDROP_CLAIMED',
      ]),
      handle: async events => {
         const { processAirdropClaimEvents } =
            await import('../../airdrop-indexer.service');
         await processAirdropClaimEvents(events);
      },
   },
];
