import { Keypair } from '@stellar/stellar-base';
import request from 'supertest';
import app from '../../app';
import { prisma } from '../../utils/prisma.utils';
import { disconnectRedis } from '../../utils/redis.utils';
import { buildProposalVoteMessage } from './proposal-vote.service';
import type { ProposalVoteChoice } from './proposal-vote.schemas';

// Requires a disposable PostgreSQL database initialized from the schema.
const describeDatabase =
   process.env.RUN_PROPOSAL_VOTE_INTEGRATION === '1' ? describe : describe.skip;

describeDatabase('Snapshot proposal votes with PostgreSQL (#1528)', () => {
   const keyId = `vote-key-${Date.now()}`;
   const [alice, bob, carol, late] = Array.from({ length: 4 }, () =>
      Keypair.random()
   );
   const SNAPSHOT = 500;
   let proposalId: string;

   const vote = (signer: Keypair, choice: ProposalVoteChoice) =>
      request(app)
         .post(`/api/v1/proposals/${proposalId}/vote`)
         .send({
            wallet: signer.publicKey(),
            vote: choice,
            signed_message: signer
               .sign(
                  buildProposalVoteMessage(
                     proposalId,
                     signer.publicKey(),
                     choice
                  )
               )
               .toString('base64'),
         });

   beforeAll(async () => {
      await prisma.indexedLedger.upsert({
         where: { id: 1 },
         create: { id: 1, ledger: 900, cursor: 'test' },
         update: { ledger: 900 },
      });
      const checkpoint = (
         holder: Keypair,
         ledger: number,
         balance: string
      ) => ({
         holder: holder.publicKey(),
         keyId,
         ledger,
         balance,
      });
      await prisma.balanceCheckpoint.createMany({
         data: [
            checkpoint(alice, 100, '1'),
            checkpoint(alice, SNAPSHOT, '20.5000001'),
            checkpoint(alice, 501, '9999'),
            checkpoint(bob, 200, '10'),
            checkpoint(bob, 600, '0'),
            checkpoint(carol, 300, '69.4999999'),
            checkpoint(late, 501, '50'),
            { ...checkpoint(bob, 200, '777'), keyId: `${keyId}-other` },
         ],
      });
      const proposal = await prisma.governanceProposal.create({
         data: {
            keyId,
            proposalId: 'prop-1',
            title: 'Snapshot vote',
            options: ['For', 'Against', 'Abstain'],
            results: {},
            snapshotLedger: SNAPSHOT,
            quorumBps: 3000,
            expiresAt: new Date(Date.now() + 3_600_000),
         },
      });
      proposalId = proposal.id;
   });

   afterAll(async () => {
      await prisma.proposalSnapshotVote.deleteMany({ where: { proposalId } });
      await prisma.activity.deleteMany({ where: { creatorId: keyId } });
      await prisma.governanceProposal.deleteMany({ where: { keyId } });
      await prisma.balanceCheckpoint.deleteMany({
         where: { keyId: { startsWith: keyId } },
      });
      await disconnectRedis();
   });

   it('weighs votes by snapshot balance, blocks duplicates and tallies', async () => {
      const first = await vote(alice, 'for');
      expect(first.status).toBe(201);
      expect(first.body.data.weight).toBe('20.5000001');

      const before = await request(app).get(
         `/api/v1/proposals/${proposalId}/tally`
      );
      expect(before.body.data.quorum_met).toBe(false);

      // Two simultaneous votes from one wallet: exactly one is recorded.
      const race = await Promise.all([
         vote(bob, 'against'),
         vote(bob, 'abstain'),
      ]);
      expect(race.map(res => res.status).sort()).toEqual([201, 409]);
      expect(race.find(res => res.status === 409)?.body.error.code).toBe(
         'AlreadyVoted'
      );

      // Bought in after the snapshot, so carries no weight.
      expect((await vote(late, 'for')).status).toBe(403);

      const tally = await request(app).get(
         `/api/v1/proposals/${proposalId}/tally`
      );
      expect(tally.status).toBe(200);
      expect(tally.body.data).toMatchObject({
         for_weight: '20.5000001',
         total_voted_weight: '30.5000001',
         total_supply_at_snapshot: '100',
         quorum_met: true,
      });

      await prisma.governanceProposal.update({
         where: { id: proposalId },
         data: { expiresAt: new Date(Date.now() - 1000) },
      });
      const closed = await vote(carol, 'for');
      expect(closed.status).toBe(409);
      expect(closed.body.error.code).toBe('VotingClosed');
   });
});
