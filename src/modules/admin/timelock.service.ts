// src/modules/admin/timelock.service.ts
// Data access and business logic for timelock proposals & protocol config changes (#1421).
//
// Complexity:
// - listPendingTimelockActions / listTimelockHistory / listTimelockProposals:
//   O(limit) time & space (bounded by MAX_PAGE_SIZE).
// - propose/execute/cancel mutations: O(1) DB writes + O(1) audit entry.

import { prisma } from '../../utils/prisma.utils';
import { logger } from '../../utils/logger.utils';
import { generateSecureId } from '../../utils/secure-id.utils';
import { MAX_PAGE_SIZE } from '../../constants/pagination.constants';
import { createAuditEntry } from './audit-log.service';
import { TIMELOCK_DELAY_MS } from './timelock.schemas';

export class TimelockNotFoundError extends Error {
   constructor() {
      super('Timelock proposal not found');
      this.name = 'TimelockNotFoundError';
   }
}

export class TimelockInvalidStateError extends Error {
   constructor(message: string) {
      super(message);
      this.name = 'TimelockInvalidStateError';
   }
}

function formatCountdown(ms: number): string {
   if (!Number.isFinite(ms) || ms <= 0) {
      return '0s';
   }

   const totalSeconds = Math.ceil(ms / 1000);
   const days = Math.floor(totalSeconds / 86400);
   const hours = Math.floor((totalSeconds % 86400) / 3600);
   const minutes = Math.floor((totalSeconds % 3600) / 60);
   const seconds = totalSeconds % 60;
   const parts: string[] = [];

   if (days > 0) parts.push(`${days}d`);
   if (hours > 0) parts.push(`${hours}h`);
   if (minutes > 0) parts.push(`${minutes}m`);
   if (seconds > 0 || parts.length === 0) parts.push(`${seconds}s`);

   return parts.join(' ');
}

function getTimelockEventType(
   status: string
): 'ActionProposed' | 'ActionExecuted' | 'ActionCancelled' {
   switch (status) {
      case 'executed':
         return 'ActionExecuted';
      case 'cancelled':
         return 'ActionCancelled';
      default:
         return 'ActionProposed';
   }
}

export function serializeTimelockAction(action: any) {
   const executionNotBefore = action.executionNotBefore
      ? new Date(action.executionNotBefore)
      : null;
   const executedAt = action.executedAt ? new Date(action.executedAt) : null;
   const executionTimestamp = executedAt ?? executionNotBefore;
   const countdownMs =
      action.status === 'pending' && executionNotBefore
         ? Math.max(0, executionNotBefore.getTime() - Date.now())
         : null;

   return {
      proposalId: action.proposalId,
      changeType: action.changeType,
      payload: action.payload ?? {},
      status: action.status,
      eventType: getTimelockEventType(action.status),
      createdAt: action.createdAt
         ? new Date(action.createdAt).toISOString()
         : null,
      executionTimestamp: executionTimestamp
         ? executionTimestamp.toISOString()
         : null,
      executionNotBefore: executionNotBefore
         ? executionNotBefore.toISOString()
         : null,
      executedAt: executedAt ? executedAt.toISOString() : null,
      cancelledAt:
         action.status === 'cancelled' && action.createdAt
            ? new Date(action.createdAt).toISOString()
            : null,
      ...(countdownMs !== null
         ? {
              countdownMs,
              countdown: formatCountdown(countdownMs),
           }
         : {}),
   };
}

export async function listPendingTimelockActions(limit = MAX_PAGE_SIZE) {
   const safeLimit = Math.min(MAX_PAGE_SIZE, Math.max(1, Math.floor(limit)));
   const actions = await prisma.timelockProposal.findMany({
      where: { status: 'pending' },
      orderBy: [{ executionNotBefore: 'asc' }, { createdAt: 'desc' }],
      take: safeLimit,
   });

   const serialized = actions.map(serializeTimelockAction);
   const nextAction = serialized.reduce<any>((earliest, current) => {
      if (!current.executionTimestamp) return earliest;
      if (!earliest) return current;
      return new Date(current.executionTimestamp).getTime() <
         new Date(earliest.executionTimestamp).getTime()
         ? current
         : earliest;
   }, null);

   return {
      actions: serialized,
      total: serialized.length,
      nextExecutionTimestamp: nextAction?.executionTimestamp ?? null,
      nextExecutionCountdownMs: nextAction?.countdownMs ?? null,
      nextExecutionCountdown: nextAction?.countdown ?? null,
   };
}

export async function listTimelockHistory(limit = MAX_PAGE_SIZE) {
   const safeLimit = Math.min(MAX_PAGE_SIZE, Math.max(1, Math.floor(limit)));
   const actions = await prisma.timelockProposal.findMany({
      where: { status: { in: ['executed', 'cancelled'] } },
      orderBy: [{ executedAt: 'desc' }, { createdAt: 'desc' }],
      take: safeLimit,
   });

   const history = actions.map(serializeTimelockAction);
   return {
      history,
      total: history.length,
   };
}

export async function listTimelockProposals(limit = MAX_PAGE_SIZE) {
   const safeLimit = Math.min(MAX_PAGE_SIZE, Math.max(1, Math.floor(limit)));
   const proposals = await prisma.governanceProposal.findMany({
      where: { keyId: 'timelock' },
      orderBy: { createdAt: 'desc' },
      take: safeLimit,
   });

   return proposals.map(p => ({
      proposalId: p.proposalId,
      title: p.title,
      status: p.status,
      expiresAt: p.expiresAt.toISOString(),
      closedAt: p.closedAt?.toISOString() ?? null,
      createdAt: p.createdAt.toISOString(),
   }));
}

export async function proposeProtocolFeeUpdate(
   input: { feeBps: number; treasuryAddress: string },
   actorWallet: string,
   onProposed?: () => Promise<void>
) {
   const executionNotBefore = new Date(Date.now() + TIMELOCK_DELAY_MS);
   const proposalId = generateSecureId('tl-fee');

   const proposal = await prisma.timelockProposal.create({
      data: {
         proposalId,
         changeType: 'update_fee',
         payload: {
            feeBps: input.feeBps,
            treasuryAddress: input.treasuryAddress,
         },
         executionNotBefore,
         status: 'pending',
      },
   });

   await createAuditEntry({
      actorWallet,
      actionType: 'PROTOCOL_FEE_PROPOSED',
      targetId: proposal.proposalId,
      payload: {
         proposalId: proposal.proposalId,
         feeBps: input.feeBps,
         treasuryAddress: input.treasuryAddress,
         executionNotBefore: proposal.executionNotBefore.toISOString(),
      },
   });

   if (onProposed) {
      await onProposed();
   }

   return {
      proposalId: proposal.proposalId,
      executionNotBefore: proposal.executionNotBefore.toISOString(),
   };
}

export async function proposeProtocolLockupUpdate(
   durationSeconds: number,
   actorWallet: string
) {
   const executionNotBefore = new Date(Date.now() + TIMELOCK_DELAY_MS);
   const proposalId = generateSecureId('tl-lockup');

   logger.info(
      {
         operation: 'propose_config_change',
         changeType: 'update_lockup',
         durationSeconds,
         executionNotBefore,
      },
      'Submitting propose_config_change contract call'
   );

   const proposal = await prisma.timelockProposal.create({
      data: {
         proposalId,
         changeType: 'update_lockup',
         payload: { durationSeconds },
         executionNotBefore,
         status: 'pending',
      },
   });

   await prisma.governanceProposal.create({
      data: {
         keyId: 'timelock',
         proposalId,
         title: 'Timelock: update_lockup',
         options: ['execute', 'cancel'],
         totalVotingWeight: '0',
         results: {},
         snapshotLedger: 0,
         expiresAt: executionNotBefore,
         status: 'active',
      },
   });

   await createAuditEntry({
      actorWallet,
      actionType: 'TIMELOCK_LOCKUP_PROPOSED',
      targetId: proposalId,
      payload: {
         proposalId,
         changeType: 'update_lockup',
         durationSeconds,
         executionNotBefore: executionNotBefore.toISOString(),
      },
   });

   await prisma.activity.create({
      data: {
         type: 'CREATOR_REGISTERED',
         actor: actorWallet,
         payload: {
            proposalId,
            changeType: 'update_lockup',
            durationSeconds,
            executionNotBefore: executionNotBefore.toISOString(),
         },
      },
   });

   return {
      proposalId: proposal.proposalId,
      executionNotBefore: proposal.executionNotBefore.toISOString(),
      changeType: 'update_lockup',
      durationSeconds,
      status: 'pending',
   };
}

export async function proposeTimelockAction(
   input: { changeType: string; payload: Record<string, unknown> },
   actorWallet: string
) {
   const executionNotBefore = new Date(Date.now() + TIMELOCK_DELAY_MS);
   const proposal = await prisma.governanceProposal.create({
      data: {
         keyId: 'timelock',
         proposalId: generateSecureId('tl'),
         title: `Timelock: ${input.changeType}`,
         options: ['execute', 'cancel'],
         totalVotingWeight: '0',
         results: {},
         snapshotLedger: 0,
         expiresAt: executionNotBefore,
         status: 'active',
      },
   });

   await createAuditEntry({
      actorWallet,
      actionType: 'TIMELOCK_PROPOSED',
      targetId: proposal.proposalId,
      payload: {
         proposalId: proposal.proposalId,
         changeType: input.changeType,
         payload: input.payload,
         executionNotBefore: executionNotBefore.toISOString(),
      },
   });

   await prisma.activity.create({
      data: {
         type: 'CREATOR_REGISTERED',
         actor: actorWallet,
         payload: {
            proposalId: proposal.proposalId,
            changeType: input.changeType,
            payload: input.payload,
            executionNotBefore: executionNotBefore.toISOString(),
         },
      },
   });

   return {
      proposalId: proposal.proposalId,
      changeType: input.changeType,
      executionNotBefore: executionNotBefore.toISOString(),
      status: 'pending',
   };
}

export async function executeTimelockProposal(
   proposalId: string,
   actorWallet: string
) {
   const proposal = await prisma.governanceProposal.findFirst({
      where: { keyId: 'timelock', proposalId },
   });

   if (!proposal) {
      throw new TimelockNotFoundError();
   }

   if (proposal.status !== 'active') {
      throw new TimelockInvalidStateError(
         `Proposal is already ${proposal.status}`
      );
   }

   if (new Date() < proposal.expiresAt) {
      throw new TimelockInvalidStateError(
         'Execution window has not opened yet'
      );
   }

   await prisma.governanceProposal.update({
      where: { keyId_proposalId: { keyId: 'timelock', proposalId } },
      data: { status: 'closed', closedAt: new Date() },
   });

   await createAuditEntry({
      actorWallet,
      actionType: 'TIMELOCK_EXECUTED',
      targetId: proposalId,
      payload: { proposalId, action: 'executed' },
   });

   await prisma.activity.create({
      data: {
         type: 'CREATOR_REGISTERED',
         actor: actorWallet,
         payload: { proposalId, action: 'executed' },
      },
   });

   return { proposalId, status: 'executed' as const };
}

export async function cancelTimelockProposal(
   proposalId: string,
   actorWallet: string
) {
   const proposal = await prisma.governanceProposal.findFirst({
      where: { keyId: 'timelock', proposalId },
   });

   if (!proposal) {
      throw new TimelockNotFoundError();
   }

   if (proposal.status !== 'active') {
      throw new TimelockInvalidStateError(
         `Proposal is already ${proposal.status}`
      );
   }

   await prisma.governanceProposal.delete({
      where: { keyId_proposalId: { keyId: 'timelock', proposalId } },
   });

   await createAuditEntry({
      actorWallet,
      actionType: 'TIMELOCK_CANCELLED',
      targetId: proposalId,
      payload: { proposalId, action: 'cancelled' },
   });

   await prisma.activity.create({
      data: {
         type: 'CREATOR_REGISTERED',
         actor: actorWallet,
         payload: { proposalId, action: 'cancelled' },
      },
   });

   return { proposalId, status: 'cancelled' as const };
}
