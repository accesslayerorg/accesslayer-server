import { IndexerChainEvent } from '../../../../utils/indexer-event-processor.utils';
import {
   canonicalInvoiceEventType,
   INVOICE_PROTOCOL_EVENT_TYPES,
} from '../../invoice-protocol.events';
import { DomainEventHandler } from '../types';

function byEventTypes(types: readonly string[]) {
   const set = new Set(types);
   return (events: IndexerChainEvent[]) =>
      events.filter(event => set.has(event.eventType));
}

export const protocolGovernanceHandlers: DomainEventHandler[] = [
   {
      id: 'contract-upgrade',
      domain: 'protocol',
      priority: 140,
      selectEvents: byEventTypes([
         'upgrade_scheduled',
         'upgrade_executed',
         'upgrade_cancelled',
      ]),
      handle: async events => {
         const { processContractUpgradeEvents } =
            await import('../../../protocol/upgrade.service');
         await processContractUpgradeEvents(events);
      },
   },
   {
      id: 'protocol-fee-change',
      domain: 'protocol',
      priority: 150,
      selectEvents: byEventTypes([
         'fee_change_queued',
         'fee_change_executed',
         'fee_change_cancelled',
      ]),
      handle: async events => {
         const { processProtocolFeeChangeEvents } =
            await import('../../../protocol/fee-change.service');
         await processProtocolFeeChangeEvents(events);
      },
   },
   {
      id: 'invoice-protocol',
      domain: 'protocol',
      priority: 160,
      selectEvents: events =>
         events.filter(event =>
            INVOICE_PROTOCOL_EVENT_TYPES.has(
               canonicalInvoiceEventType(event.eventType)
            )
         ),
      handle: async events => {
         const { processInvoiceProtocolEvents } =
            await import('../../invoice-protocol-indexer.service');
         await processInvoiceProtocolEvents(events);
      },
   },
   {
      id: 'governance-proposal',
      domain: 'governance',
      priority: 240,
      selectEvents: byEventTypes([
         'PROPOSAL_CREATED',
         'ProposalCreated',
         'VOTE_CAST',
         'VoteCast',
         'PROPOSAL_EXECUTED',
         'ProposalExecuted',
      ]),
      handle: async events => {
         const { processGovernanceProposalEvents } =
            await import('../../governance-proposal-indexer.service');
         await processGovernanceProposalEvents(events);
      },
   },
   {
      id: 'conviction',
      domain: 'governance',
      priority: 250,
      selectEvents: async events => {
         const { isConvictionEvent } =
            await import('../../conviction-indexer.service');
         return events.filter(isConvictionEvent);
      },
      handle: async events => {
         const { processConvictionEvents } =
            await import('../../conviction-indexer.service');
         await processConvictionEvents(events);
      },
   },
   {
      id: 'protocol-escape',
      domain: 'protocol',
      priority: 270,
      selectEvents: async events => {
         const { isProtocolEscapeEvent } =
            await import('../../protocol-escape-indexer.service');
         return events.filter(isProtocolEscapeEvent);
      },
      handle: async events => {
         const { processProtocolEscapeEvents } =
            await import('../../protocol-escape-indexer.service');
         await processProtocolEscapeEvents(events);
      },
   },
   {
      id: 'token-rescue',
      domain: 'protocol',
      priority: 280,
      selectEvents: async events => {
         const { isTokenRescueEvent } =
            await import('../../token-rescue-indexer.service');
         return events.filter(isTokenRescueEvent);
      },
      handle: async events => {
         const { processTokenRescueEvents } =
            await import('../../token-rescue-indexer.service');
         await processTokenRescueEvents(events);
      },
   },
   {
      id: 'key-poll',
      domain: 'governance',
      priority: 290,
      selectEvents: byEventTypes([
         'PollCreated',
         'POLL_CREATED',
         'PollVoteCast',
         'POLL_VOTE_CAST',
         'PollClosed',
         'POLL_CLOSED',
      ]),
      handle: async events => {
         const { processKeyPollEvents } =
            await import('../../key-poll-indexer.service');
         await processKeyPollEvents(events);
      },
   },
   {
      id: 'payment-asset',
      domain: 'protocol',
      priority: 320,
      selectEvents: async events => {
         const { isPaymentAssetEvent } =
            await import('../../payment-asset-indexer.service');
         return events.filter(isPaymentAssetEvent);
      },
      handle: async events => {
         const { processPaymentAssetEvents } =
            await import('../../payment-asset-indexer.service');
         await processPaymentAssetEvents(events);
      },
   },
   {
      id: 'bounty',
      domain: 'governance',
      priority: 330,
      selectEvents: async events => {
         const { isBountyEvent } = await import('../../bounty-indexer.service');
         return events.filter(isBountyEvent);
      },
      handle: async events => {
         const { processBountyEvents } =
            await import('../../bounty-indexer.service');
         await processBountyEvents(events);
      },
   },
   {
      id: 'governance-delegation',
      domain: 'governance',
      priority: 550,
      selectEvents: byEventTypes([
         'DELEGATION_SET',
         'VotingDelegated',
         'VOTING_DELEGATED',
         'voting_delegated',
         'DELEGATION_REVOKED',
         'DelegationRevoked',
         'delegation_revoked',
      ]),
      handle: async events => {
         const { processVotingDelegationEvents } =
            await import('../../../governance/governance-delegation-indexer.service');
         await processVotingDelegationEvents(events);
      },
   },
   {
      id: 'pol',
      domain: 'protocol',
      priority: 560,
      selectEvents: byEventTypes([
         'pol_funded',
         'POL_FUNDED',
         'PolFunded',
         'backstop_applied',
         'BACKSTOP_APPLIED',
         'BackstopApplied',
         'backstop_repaid',
         'BACKSTOP_REPAID',
         'BackstopRepaid',
      ]),
      handle: async events => {
         const { processPolEvents } =
            await import('../../../pol/pol-indexer.service');
         await processPolEvents(events);
      },
   },
];
