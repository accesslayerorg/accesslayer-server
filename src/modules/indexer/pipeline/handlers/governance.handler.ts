import type { IndexerChainEvent } from '../../../../utils/indexer-event-processor.utils';
import type { IndexerHandlerRegistry } from '../types';

function isGovernanceProposalEvent(event: IndexerChainEvent): boolean {
   return (
      event.eventType === 'PROPOSAL_CREATED' ||
      event.eventType === 'ProposalCreated' ||
      event.eventType === 'VOTE_CAST' ||
      event.eventType === 'VoteCast' ||
      event.eventType === 'PROPOSAL_EXECUTED' ||
      event.eventType === 'ProposalExecuted'
   );
}

function isKeyPollEvent(event: IndexerChainEvent): boolean {
   return [
      'PollCreated',
      'POLL_CREATED',
      'PollVoteCast',
      'POLL_VOTE_CAST',
      'PollClosed',
      'POLL_CLOSED',
   ].includes(event.eventType);
}

export function registerGovernanceHandlers(
   registry: IndexerHandlerRegistry
): void {
   registry.registerPredicate({
      id: 'governance:contract-upgrades',
      domain: 'governance',
      order: 140,
      eventTypes: [
         'upgrade_scheduled',
         'upgrade_executed',
         'upgrade_cancelled',
      ],
      matches: event =>
         [
            'upgrade_scheduled',
            'upgrade_executed',
            'upgrade_cancelled',
         ].includes(event.eventType),
      handle: async events => {
         const { processContractUpgradeEvents } =
            await import('../../../protocol/upgrade.service');
         await processContractUpgradeEvents(events);
      },
   });

   registry.registerPredicate({
      id: 'governance:protocol-fee-changes',
      domain: 'governance',
      order: 150,
      eventTypes: [
         'fee_change_queued',
         'fee_change_executed',
         'fee_change_cancelled',
      ],
      matches: event =>
         [
            'fee_change_queued',
            'fee_change_executed',
            'fee_change_cancelled',
         ].includes(event.eventType),
      handle: async events => {
         const { processProtocolFeeChangeEvents } =
            await import('../../../protocol/fee-change.service');
         await processProtocolFeeChangeEvents(events);
      },
   });

   registry.registerPredicate({
      id: 'governance:proposals',
      domain: 'governance',
      order: 240,
      eventTypes: [
         'PROPOSAL_CREATED',
         'ProposalCreated',
         'VOTE_CAST',
         'VoteCast',
         'PROPOSAL_EXECUTED',
         'ProposalExecuted',
      ],
      matches: isGovernanceProposalEvent,
      handle: async events => {
         const { processGovernanceProposalEvents } =
            await import('../../governance-proposal-indexer.service');
         await processGovernanceProposalEvents(events);
      },
   });

   registry.register({
      id: 'governance:conviction',
      domain: 'governance',
      order: 250,
      select: async events => {
         const { isConvictionEvent } =
            await import('../../conviction-indexer.service');
         return events.filter(isConvictionEvent);
      },
      handle: async events => {
         const { processConvictionEvents } =
            await import('../../conviction-indexer.service');
         await processConvictionEvents(events);
      },
   });

   registry.register({
      id: 'governance:protocol-escape',
      domain: 'governance',
      order: 270,
      select: async events => {
         const { isProtocolEscapeEvent } =
            await import('../../protocol-escape-indexer.service');
         return events.filter(isProtocolEscapeEvent);
      },
      handle: async events => {
         const { processProtocolEscapeEvents } =
            await import('../../protocol-escape-indexer.service');
         await processProtocolEscapeEvents(events);
      },
   });

   registry.register({
      id: 'governance:token-rescue',
      domain: 'governance',
      order: 280,
      select: async events => {
         const { isTokenRescueEvent } =
            await import('../../token-rescue-indexer.service');
         return events.filter(isTokenRescueEvent);
      },
      handle: async events => {
         const { processTokenRescueEvents } =
            await import('../../token-rescue-indexer.service');
         await processTokenRescueEvents(events);
      },
   });

   registry.registerPredicate({
      id: 'governance:key-polls',
      domain: 'governance',
      order: 290,
      eventTypes: [
         'PollCreated',
         'POLL_CREATED',
         'PollVoteCast',
         'POLL_VOTE_CAST',
         'PollClosed',
         'POLL_CLOSED',
      ],
      matches: isKeyPollEvent,
      handle: async events => {
         const { processKeyPollEvents } =
            await import('../../key-poll-indexer.service');
         await processKeyPollEvents(events);
      },
   });

   registry.register({
      id: 'governance:treasury',
      domain: 'governance',
      order: 480,
      select: async events => {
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
   });

   registry.register({
      id: 'governance:early-incentive',
      domain: 'governance',
      order: 490,
      select: async events => {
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
   });

   registry.register({
      id: 'governance:issuer-verification',
      domain: 'governance',
      order: 500,
      select: async events => {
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
   });

   registry.register({
      id: 'governance:health-score',
      domain: 'governance',
      order: 510,
      select: async events => {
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
   });

   registry.register({
      id: 'governance:badge-minted',
      domain: 'governance',
      order: 520,
      select: async events => {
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
   });

   registry.register({
      id: 'governance:staking-epoch',
      domain: 'governance',
      order: 530,
      select: async events => {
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
   });

   registry.registerPredicate({
      id: 'governance:voting-delegation',
      domain: 'governance',
      order: 550,
      eventTypes: [
         'DELEGATION_SET',
         'VotingDelegated',
         'VOTING_DELEGATED',
         'voting_delegated',
         'DELEGATION_REVOKED',
         'DelegationRevoked',
         'delegation_revoked',
      ],
      matches: event =>
         [
            'DELEGATION_SET',
            'VotingDelegated',
            'VOTING_DELEGATED',
            'voting_delegated',
            'DELEGATION_REVOKED',
            'DelegationRevoked',
            'delegation_revoked',
         ].includes(event.eventType),
      handle: async events => {
         const { processVotingDelegationEvents } =
            await import('../../../governance/governance-delegation-indexer.service');
         await processVotingDelegationEvents(events);
      },
   });
}
