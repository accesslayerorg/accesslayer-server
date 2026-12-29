import {
   canonicalInvoiceEventType,
   INVOICE_PROTOCOL_EVENT_TYPES,
} from '../../invoice-protocol.events';
import type { IndexerHandlerRegistry } from '../types';

export function registerMarketsHandlers(
   registry: IndexerHandlerRegistry
): void {
   registry.registerPredicate({
      id: 'markets:invoice-protocol',
      domain: 'markets',
      order: 160,
      matches: event =>
         INVOICE_PROTOCOL_EVENT_TYPES.has(
            canonicalInvoiceEventType(event.eventType)
         ),
      handle: async events => {
         const { processInvoiceProtocolEvents } =
            await import('../../invoice-protocol-indexer.service');
         await processInvoiceProtocolEvents(events);
      },
   });

   registry.registerPredicate({
      id: 'markets:spotlight-bids',
      domain: 'markets',
      order: 170,
      eventTypes: [
         'SpotlightBidPlaced',
         'SPOTLIGHT_BID_PLACED',
         'SpotlightAwarded',
         'SPOTLIGHT_AWARDED',
      ],
      matches: event =>
         [
            'SpotlightBidPlaced',
            'SPOTLIGHT_BID_PLACED',
            'SpotlightAwarded',
            'SPOTLIGHT_AWARDED',
         ].includes(event.eventType),
      handle: async events => {
         const { processSpotlightBidEvents } =
            await import('../../spotlight-bid-indexer.service');
         await processSpotlightBidEvents(events);
      },
   });

   registry.register({
      id: 'markets:bounty',
      domain: 'markets',
      order: 330,
      select: async events => {
         const { isBountyEvent } = await import('../../bounty-indexer.service');
         return events.filter(isBountyEvent);
      },
      handle: async events => {
         const { processBountyEvents } =
            await import('../../bounty-indexer.service');
         await processBountyEvents(events);
      },
   });

   registry.register({
      id: 'markets:milestone-claim',
      domain: 'markets',
      order: 340,
      select: async events => {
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
   });

   registry.registerPredicate({
      id: 'markets:dividends',
      domain: 'markets',
      order: 420,
      eventTypes: [
         'DividendSnapshotCreated',
         'DIVIDEND_SNAPSHOT_CREATED',
         'DIVIDEND_DISTRIBUTED',
         'DividendClaimed',
         'DIVIDEND_CLAIMED',
      ],
      matches: event =>
         event.eventType === 'DividendSnapshotCreated' ||
         event.eventType === 'DIVIDEND_SNAPSHOT_CREATED' ||
         event.eventType === 'DIVIDEND_DISTRIBUTED' ||
         event.eventType === 'DividendClaimed' ||
         event.eventType === 'DIVIDEND_CLAIMED',
      handle: async events => {
         const { processDividendEvents } =
            await import('../../dividend-indexer.service');
         await processDividendEvents(events, { advanceCursor: false });
      },
   });

   registry.registerPredicate({
      id: 'markets:revenue-share',
      domain: 'markets',
      order: 430,
      eventTypes: [
         'RevenueDistributed',
         'REVENUE_DISTRIBUTED',
         'RevenueShareClaimed',
         'REVENUE_SHARE_CLAIMED',
      ],
      matches: event =>
         event.eventType === 'RevenueDistributed' ||
         event.eventType === 'REVENUE_DISTRIBUTED' ||
         event.eventType === 'RevenueShareClaimed' ||
         event.eventType === 'REVENUE_SHARE_CLAIMED',
      handle: async events => {
         const { processRevenueShareEvents } =
            await import('../../revenue-share-indexer.service');
         await processRevenueShareEvents(events);
      },
   });

   registry.register({
      id: 'markets:lp',
      domain: 'markets',
      order: 440,
      select: async events => {
         const { isLpEventType } = await import('../../lp-indexer.service');
         return events.filter(event => isLpEventType(event.eventType));
      },
      handle: async events => {
         const { processLpEvents } = await import('../../lp-indexer.service');
         await processLpEvents(events);
      },
   });

   registry.registerPredicate({
      id: 'markets:co-creators',
      domain: 'markets',
      order: 450,
      eventTypes: [
         'CO_CREATOR_ADDED',
         'CoCreatorAdded',
         'CO_CREATOR_SET',
         'CoCreatorSet',
         'co_set',
         'CO_CREATOR_REMOVED',
         'CoCreatorRemoved',
         'cc_rm',
      ],
      matches: event =>
         event.eventType === 'CO_CREATOR_ADDED' ||
         event.eventType === 'CoCreatorAdded' ||
         event.eventType === 'CO_CREATOR_SET' ||
         event.eventType === 'CoCreatorSet' ||
         event.eventType === 'co_set' ||
         event.eventType === 'CO_CREATOR_REMOVED' ||
         event.eventType === 'CoCreatorRemoved' ||
         event.eventType === 'cc_rm',
      handle: async events => {
         const { processCoCreatorEvents } =
            await import('../../co-creator-indexer.service');
         await processCoCreatorEvents(events);
      },
   });

   registry.registerPredicate({
      id: 'markets:reserves',
      domain: 'markets',
      order: 460,
      eventTypes: [
         'RESERVE_ACCRUED',
         'ReserveAccrued',
         'RESERVE_DEPLOYED',
         'ReserveDeployed',
      ],
      matches: event =>
         event.eventType === 'RESERVE_ACCRUED' ||
         event.eventType === 'ReserveAccrued' ||
         event.eventType === 'RESERVE_DEPLOYED' ||
         event.eventType === 'ReserveDeployed',
      handle: async events => {
         const { processReserveEvents } =
            await import('../../reserve-indexer.service');
         await processReserveEvents(events);
      },
   });

   registry.registerPredicate({
      id: 'markets:tips',
      domain: 'markets',
      order: 470,
      eventTypes: ['TIP_SENT', 'TipSent', 'tip'],
      matches: event =>
         event.eventType === 'TIP_SENT' ||
         event.eventType === 'TipSent' ||
         event.eventType === 'tip',
      handle: async events => {
         const { processTipEvents } = await import('../../tip-indexer.service');
         await processTipEvents(events);
      },
   });

   registry.registerPredicate({
      id: 'markets:campaign',
      domain: 'markets',
      order: 540,
      eventTypes: [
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
      ],
      matches: event =>
         [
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
         ].includes(event.eventType) &&
         (event.campaignId !== undefined || event.campaign_id !== undefined),
      handle: async events => {
         const { processCampaignEvents } =
            await import('../../campaign-indexer.service');
         await processCampaignEvents(events);
      },
   });

   registry.registerPredicate({
      id: 'markets:pol',
      domain: 'markets',
      order: 560,
      eventTypes: [
         'pol_funded',
         'POL_FUNDED',
         'PolFunded',
         'backstop_applied',
         'BACKSTOP_APPLIED',
         'BackstopApplied',
         'backstop_repaid',
         'BACKSTOP_REPAID',
         'BackstopRepaid',
      ],
      matches: event =>
         [
            'pol_funded',
            'POL_FUNDED',
            'PolFunded',
            'backstop_applied',
            'BACKSTOP_APPLIED',
            'BackstopApplied',
            'backstop_repaid',
            'BACKSTOP_REPAID',
            'BackstopRepaid',
         ].includes(event.eventType),
      handle: async events => {
         const { processPolEvents } =
            await import('../../../pol/pol-indexer.service');
         await processPolEvents(events);
      },
   });

   registry.registerPredicate({
      id: 'markets:marketplace',
      domain: 'markets',
      order: 580,
      eventTypes: [
         'marketplaceapproved',
         'marketplacerevoked',
         'royaltyenforcementset',
      ],
      matches: event =>
         [
            'marketplaceapproved',
            'marketplacerevoked',
            'royaltyenforcementset',
         ].includes(event.eventType.replace(/[^a-z]/gi, '').toLowerCase()),
      handle: async events => {
         const { processMarketplaceEvents } =
            await import('../../marketplace-indexer.service');
         await processMarketplaceEvents(events);
      },
   });
}
