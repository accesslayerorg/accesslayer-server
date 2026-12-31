// src/modules/governance/proposal-vote.service.ts
//
// Signed for/against/abstain votes weighted by the voter's key balance at the
// proposal's snapshot ledger (#1528).
//
// Balances come from the indexed `balance_checkpoints` (#1323), not Horizon:
// keys are Soroban contract balances, which Horizon does not expose, and
// Horizon's account endpoint only reports current balances. Voter weight and
// total supply are read from the same checkpoints, so they always agree.

import { createHash } from 'crypto';
import { Keypair } from '@stellar/stellar-base';
import { Decimal } from '@prisma/client/runtime/library';
import { ErrorCode } from '../../constants/error.constants';
import {
   AppError,
   ConflictError,
   ForbiddenError,
   NotFoundError,
   ServiceUnavailableError,
} from '../../errors/app-error';
import { logger } from '../../utils/logger.utils';
import { prisma } from '../../utils/prisma.utils';
import {
   DEFAULT_QUORUM_BPS,
   getSnapshotLedger,
} from './governance-proposals.service';
import type {
   ProposalVoteChoice,
   SubmitProposalVoteInput,
} from './proposal-vote.schemas';

// Summed balances can exceed Decimal's default 20 significant digits.
const WeightDecimal = Decimal.clone({ precision: 100 });

const BPS_DENOMINATOR = 10_000;

export class AlreadyVotedError extends AppError {
   constructor() {
      super(
         409,
         ErrorCode.ALREADY_VOTED,
         'Wallet has already voted on this proposal'
      );
   }
}

export class VotingClosedError extends AppError {
   constructor() {
      super(409, ErrorCode.VOTING_CLOSED, 'Voting on this proposal has closed');
   }
}

export interface ProposalVoteResult {
   proposal_id: string;
   wallet: string;
   vote: ProposalVoteChoice;
   weight: string;
   snapshot_block: number;
   voted_at: string;
}

export interface ProposalTally {
   proposal_id: string;
   for_weight: string;
   against_weight: string;
   abstain_weight: string;
   total_voted_weight: string;
   total_supply_at_snapshot: string;
   snapshot_block: number;
   quorum_bps: number;
   quorum_met: boolean;
   voting_end: string;
}

/**
 * Digest the voter signs:
 *   SHA256("governance:vote:<proposal id>:<wallet>:<vote>")
 *
 * The proposal id is the globally unique internal id, because on-chain
 * proposal ids are only unique per key. Replaying a signature is harmless:
 * each wallet can vote once per proposal.
 */
export function buildProposalVoteMessage(
   proposalId: string,
   wallet: string,
   vote: ProposalVoteChoice
): Buffer {
   return createHash('sha256')
      .update(`governance:vote:${proposalId}:${wallet}:${vote}`, 'utf8')
      .digest();
}

async function getProposal(id: string) {
   const proposal = await prisma.governanceProposal.findUnique({
      where: { id },
      select: {
         id: true,
         keyId: true,
         status: true,
         expiresAt: true,
         snapshotLedger: true,
         quorumBps: true,
      },
   });
   if (!proposal) {
      throw new NotFoundError('Proposal not found');
   }
   return proposal;
}

/** Key balance of `wallet` after the last change at or before `ledger`. */
export async function getBalanceAtLedger(
   wallet: string,
   keyId: string,
   ledger: number
): Promise<Decimal> {
   const checkpoint = await prisma.balanceCheckpoint.findFirst({
      where: { holder: wallet, keyId, ledger: { lte: ledger } },
      orderBy: { ledger: 'desc' },
      select: { balance: true },
   });
   return new WeightDecimal(checkpoint?.balance.toString() ?? 0);
}

/** Sum of every holder's key balance as of `ledger`. */
export async function getTotalSupplyAtLedger(
   keyId: string,
   ledger: number
): Promise<Decimal> {
   const rows = await prisma.$queryRaw<Array<{ supply: string }>>`
      SELECT COALESCE(SUM(balance), 0)::text AS supply
      FROM (
         SELECT DISTINCT ON ("holder") "balance" AS balance
         FROM "balance_checkpoints"
         WHERE "keyId" = ${keyId} AND "ledger" <= ${ledger}
         ORDER BY "holder", "ledger" DESC
      ) AS holdings
   `;
   return new WeightDecimal(rows[0]?.supply ?? 0);
}

/** True when `voted / supply` reaches the quorum threshold. */
export function isQuorumMet(
   voted: Decimal,
   supply: Decimal,
   quorumBps: number
): boolean {
   return (
      supply.gt(0) && voted.times(BPS_DENOMINATOR).gte(supply.times(quorumBps))
   );
}

/**
 * Record a signed vote weighted by the wallet's balance at the snapshot.
 *
 * @throws {NotFoundError} 404 — no such proposal
 * @throws {VotingClosedError} 409 — proposal resolved or past its deadline
 * @throws {ForbiddenError} 403 — bad signature, or no balance at the snapshot
 * @throws {AlreadyVotedError} 409 — wallet already voted
 * @throws {ConflictError} 409 — proposal has no snapshot ledger
 * @throws {ServiceUnavailableError} 503 — snapshot ledger not indexed yet
 */
export async function submitProposalVote(
   id: string,
   { wallet, vote, signed_message: signature }: SubmitProposalVoteInput
): Promise<ProposalVoteResult> {
   const proposal = await getProposal(id);

   if (proposal.status !== 'active' || new Date() >= proposal.expiresAt) {
      throw new VotingClosedError();
   }

   const verified = Keypair.fromPublicKey(wallet).verify(
      buildProposalVoteMessage(proposal.id, wallet, vote),
      Buffer.from(signature, 'base64')
   );
   if (!verified) {
      throw new ForbiddenError('Invalid vote signature');
   }

   const existing = await prisma.proposalSnapshotVote.findUnique({
      where: { proposalId_wallet: { proposalId: proposal.id, wallet } },
      select: { id: true },
   });
   if (existing) {
      throw new AlreadyVotedError();
   }

   const { keyId, snapshotLedger } = proposal;
   if (snapshotLedger <= 0) {
      throw new ConflictError('Proposal has no snapshot block to weigh votes');
   }
   if ((await getSnapshotLedger()) < snapshotLedger) {
      throw new ServiceUnavailableError(
         'Proposal snapshot block has not been indexed yet'
      );
   }

   const weight = await getBalanceAtLedger(wallet, keyId, snapshotLedger);
   if (weight.lte(0)) {
      throw new ForbiddenError(
         'Wallet held no keys at the proposal snapshot block'
      );
   }

   try {
      const created = await prisma.$transaction(async tx => {
         const row = await tx.proposalSnapshotVote.create({
            data: {
               proposalId: proposal.id,
               wallet,
               vote,
               weight: weight.toFixed(),
               snapshotLedger,
               signature,
            },
         });
         await tx.activity.create({
            data: {
               type: 'GOVERNANCE_VOTE_CAST',
               actor: wallet,
               creatorId: keyId,
               payload: {
                  keyId,
                  proposalId: proposal.id,
                  vote,
                  weight: weight.toFixed(),
                  snapshotLedger,
               },
            },
         });
         return row;
      });

      logger.info(
         {
            operation: 'snapshot_vote',
            keyId,
            proposalId: proposal.id,
            voter: wallet,
            vote,
            weight: weight.toFixed(),
            snapshotLedger,
         },
         'Recorded snapshot-weighted proposal vote'
      );

      return {
         proposal_id: proposal.id,
         wallet,
         vote,
         weight: weight.toFixed(),
         snapshot_block: snapshotLedger,
         voted_at: created.createdAt.toISOString(),
      };
   } catch (error) {
      // Lost a race with a concurrent vote from the same wallet.
      if ((error as { code?: string })?.code === 'P2002') {
         throw new AlreadyVotedError();
      }
      throw error;
   }
}

/**
 * Snapshot vote tally with quorum measured against supply at the snapshot.
 *
 * @throws {NotFoundError} 404 — no such proposal
 */
export async function getProposalTally(id: string): Promise<ProposalTally> {
   const proposal = await getProposal(id);

   const [groups, supply] = await Promise.all([
      prisma.proposalSnapshotVote.groupBy({
         by: ['vote'],
         where: { proposalId: proposal.id },
         _sum: { weight: true },
      }),
      getTotalSupplyAtLedger(proposal.keyId, proposal.snapshotLedger),
   ]);

   const weightOf = (choice: ProposalVoteChoice): Decimal =>
      new WeightDecimal(
         groups.find(group => group.vote === choice)?._sum.weight?.toString() ??
            0
      );
   const forWeight = weightOf('for');
   const againstWeight = weightOf('against');
   const abstainWeight = weightOf('abstain');
   const voted = forWeight.plus(againstWeight).plus(abstainWeight);
   const quorumBps = proposal.quorumBps ?? DEFAULT_QUORUM_BPS;

   return {
      proposal_id: proposal.id,
      for_weight: forWeight.toFixed(),
      against_weight: againstWeight.toFixed(),
      abstain_weight: abstainWeight.toFixed(),
      total_voted_weight: voted.toFixed(),
      total_supply_at_snapshot: supply.toFixed(),
      snapshot_block: proposal.snapshotLedger,
      quorum_bps: quorumBps,
      quorum_met: isQuorumMet(voted, supply, quorumBps),
      voting_end: proposal.expiresAt.toISOString(),
   };
}
