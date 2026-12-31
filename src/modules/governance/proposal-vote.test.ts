import { Keypair } from '@stellar/stellar-base';
import { Decimal } from '@prisma/client/runtime/library';
import express from 'express';
import request from 'supertest';
import { errorHandler } from '../../middlewares/error.middleware';
import { prisma } from '../../utils/prisma.utils';
import proposalVoteRouter from './proposal-vote.routes';
import { buildProposalVoteMessage, isQuorumMet } from './proposal-vote.service';
import type { ProposalVoteChoice } from './proposal-vote.schemas';

jest.mock('../../utils/prisma.utils', () => {
   const client = {
      governanceProposal: { findUnique: jest.fn() },
      proposalSnapshotVote: {
         findUnique: jest.fn(),
         create: jest.fn(),
         groupBy: jest.fn(),
      },
      balanceCheckpoint: { findFirst: jest.fn() },
      indexedLedger: { findFirst: jest.fn() },
      activity: { create: jest.fn() },
      $queryRaw: jest.fn(),
      $transaction: jest.fn(),
   };
   return { prisma: client };
});

const app = express();
app.use(express.json());
app.use('/proposals', proposalVoteRouter);
app.use(errorHandler);

const db = prisma as any;
const voter = Keypair.random();
const WALLET = voter.publicKey();
const PROPOSAL_ID = 'gov-db-1';

const proposal = {
   id: PROPOSAL_ID,
   keyId: 'key-1',
   status: 'active',
   expiresAt: new Date(Date.now() + 60_000),
   snapshotLedger: 500,
   quorumBps: 3000,
};

function sign(
   vote: ProposalVoteChoice,
   { signer = voter, proposalId = PROPOSAL_ID } = {}
): string {
   return signer
      .sign(buildProposalVoteMessage(proposalId, WALLET, vote))
      .toString('base64');
}

const postVote = (
   vote: ProposalVoteChoice = 'for',
   signed_message = sign(vote)
) =>
   request(app)
      .post(`/proposals/${PROPOSAL_ID}/vote`)
      .send({ wallet: WALLET, vote, signed_message });

const getTally = () => request(app).get(`/proposals/${PROPOSAL_ID}/tally`);

beforeEach(() => {
   jest.resetAllMocks();
   db.governanceProposal.findUnique.mockResolvedValue(proposal);
   db.proposalSnapshotVote.findUnique.mockResolvedValue(null);
   db.proposalSnapshotVote.create.mockResolvedValue({
      createdAt: new Date('2026-12-21T00:00:00.000Z'),
   });
   db.balanceCheckpoint.findFirst.mockResolvedValue({
      balance: new Decimal('12.3456789'),
   });
   db.indexedLedger.findFirst.mockResolvedValue({ ledger: 600 });
   db.$transaction.mockImplementation((run: (tx: unknown) => unknown) =>
      run(db)
   );
});

describe('POST /proposals/:id/vote (#1528)', () => {
   it.each(['for', 'against', 'abstain'] as const)(
      'records a %s vote with the exact balance at the snapshot block',
      async vote => {
         const res = await postVote(vote);

         expect(res.status).toBe(201);
         expect(res.body.data).toEqual({
            proposal_id: PROPOSAL_ID,
            wallet: WALLET,
            vote,
            weight: '12.3456789',
            snapshot_block: 500,
            voted_at: '2026-12-21T00:00:00.000Z',
         });
         expect(db.balanceCheckpoint.findFirst).toHaveBeenCalledWith(
            expect.objectContaining({
               where: {
                  holder: WALLET,
                  keyId: 'key-1',
                  ledger: { lte: 500 },
               },
               orderBy: { ledger: 'desc' },
            })
         );
         expect(db.proposalSnapshotVote.create).toHaveBeenCalledWith({
            data: expect.objectContaining({
               proposalId: PROPOSAL_ID,
               wallet: WALLET,
               vote,
               weight: '12.3456789',
               snapshotLedger: 500,
            }),
         });
      }
   );

   it('rejects a duplicate vote with 409 AlreadyVoted', async () => {
      db.proposalSnapshotVote.findUnique.mockResolvedValue({ id: 'v1' });

      const res = await postVote('against');

      expect(res.status).toBe(409);
      expect(res.body.error.code).toBe('AlreadyVoted');
      expect(db.proposalSnapshotVote.create).not.toHaveBeenCalled();
   });

   it('maps a concurrent duplicate insert to 409 AlreadyVoted', async () => {
      db.proposalSnapshotVote.create.mockRejectedValue({ code: 'P2002' });

      const res = await postVote();

      expect(res.status).toBe(409);
      expect(res.body.error.code).toBe('AlreadyVoted');
   });

   it.each([
      ['past voting_end', { expiresAt: new Date(Date.now() - 1) }],
      ['already resolved', { status: 'passed' }],
   ])('rejects a vote %s with VotingClosed', async (_label, override) => {
      db.governanceProposal.findUnique.mockResolvedValue({
         ...proposal,
         ...override,
      });

      const res = await postVote();

      expect(res.status).toBe(409);
      expect(res.body.error.code).toBe('VotingClosed');
      expect(db.proposalSnapshotVote.create).not.toHaveBeenCalled();
   });

   it.each([
      ['another wallet', () => sign('for', { signer: Keypair.random() })],
      ['another choice', () => sign('against')],
      ['another proposal', () => sign('for', { proposalId: 'gov-db-2' })],
   ])('rejects a signature made for %s', async (_label, signature) => {
      const res = await postVote('for', signature());

      expect(res.status).toBe(403);
      expect(db.proposalSnapshotVote.create).not.toHaveBeenCalled();
   });

   it.each([
      ['no checkpoint by the snapshot block', null],
      ['a zero balance at the snapshot block', { balance: new Decimal(0) }],
   ])('rejects a wallet with %s', async (_label, checkpoint) => {
      db.balanceCheckpoint.findFirst.mockResolvedValue(checkpoint);

      expect((await postVote()).status).toBe(403);
      expect(db.proposalSnapshotVote.create).not.toHaveBeenCalled();
   });

   it('returns 503 until the snapshot block has been indexed', async () => {
      db.indexedLedger.findFirst.mockResolvedValue({ ledger: 499 });

      expect((await postVote()).status).toBe(503);
   });

   it('returns 409 for a proposal without a snapshot block', async () => {
      db.governanceProposal.findUnique.mockResolvedValue({
         ...proposal,
         snapshotLedger: 0,
      });

      const res = await postVote();

      expect(res.status).toBe(409);
      expect(res.body.error.code).toBe('CONFLICT');
   });

   it('returns 404 for an unknown proposal', async () => {
      db.governanceProposal.findUnique.mockResolvedValue(null);

      expect((await postVote()).status).toBe(404);
   });

   it.each([
      { wallet: 'GBAD' },
      { vote: 'maybe' },
      { signed_message: 'not-a-signature' },
   ])('returns 422 for an invalid body: %j', async override => {
      const res = await request(app)
         .post(`/proposals/${PROPOSAL_ID}/vote`)
         .send({
            wallet: WALLET,
            vote: 'for',
            signed_message: sign('for'),
            ...override,
         });

      expect(res.status).toBe(422);
   });
});

describe('GET /proposals/:id/tally (#1528)', () => {
   it('sums each vote type and checks quorum against snapshot supply', async () => {
      db.proposalSnapshotVote.groupBy.mockResolvedValue([
         { vote: 'for', _sum: { weight: new Decimal('20.5') } },
         { vote: 'against', _sum: { weight: new Decimal('9') } },
         { vote: 'abstain', _sum: { weight: new Decimal('0.5') } },
      ]);
      db.$queryRaw.mockResolvedValue([{ supply: '100.0000000' }]);

      const res = await getTally();

      expect(res.status).toBe(200);
      expect(res.body.data).toEqual({
         proposal_id: PROPOSAL_ID,
         for_weight: '20.5',
         against_weight: '9',
         abstain_weight: '0.5',
         total_voted_weight: '30',
         total_supply_at_snapshot: '100',
         snapshot_block: 500,
         quorum_bps: 3000,
         quorum_met: true,
         voting_end: proposal.expiresAt.toISOString(),
      });
   });

   it('returns zero weights and no quorum before any vote', async () => {
      db.proposalSnapshotVote.groupBy.mockResolvedValue([]);
      db.$queryRaw.mockResolvedValue([{ supply: '100' }]);

      const res = await getTally();

      expect(res.body.data).toMatchObject({
         for_weight: '0',
         against_weight: '0',
         abstain_weight: '0',
         quorum_met: false,
      });
   });

   it('returns 404 for an unknown proposal', async () => {
      db.governanceProposal.findUnique.mockResolvedValue(null);

      expect((await getTally()).status).toBe(404);
   });
});

describe('isQuorumMet', () => {
   it.each([
      ['30', '100', 3000, true],
      ['29.9999999', '100', 3000, false],
      ['0', '0', 0, false],
   ])('voted %s of %s at %i bps -> %s', (voted, supply, bps, expected) => {
      expect(isQuorumMet(new Decimal(voted), new Decimal(supply), bps)).toBe(
         expected
      );
   });
});
