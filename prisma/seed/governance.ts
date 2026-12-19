import type { SeedContext } from './context';

export async function seedGovernance(ctx: SeedContext): Promise<void> {
   const { prisma, plan, creatorIds } = ctx;

   for (const p of plan.proposals) {
      const keyId = creatorIds.get(p.handle) as string;
      const results: Record<string, string> = {};
      p.options.forEach(o => (results[o] = '0'));
      for (const v of p.votes) {
         const label = p.options[v.optionIndex];
         results[label] = String(Number(results[label]) + v.weight);
      }
      const totalVotingWeight = p.votes.reduce((s, v) => s + v.weight, 0);
      const data = {
         title: p.title,
         options: p.options,
         totalVotingWeight: String(totalVotingWeight),
         results,
         snapshotLedger: p.snapshotLedger,
         snapshotTotalWeight: String(p.snapshotTotalWeight),
         expiresAt: p.expiresAt,
         status: 'active',
      };
      await prisma.governanceProposal.upsert({
         where: { keyId_proposalId: { keyId, proposalId: p.proposalId } },
         create: { keyId, proposalId: p.proposalId, ...data },
         update: data,
      });

      for (const v of p.votes) {
         await prisma.governanceVote.upsert({
            where: {
               keyId_proposalId_voter: {
                  keyId,
                  proposalId: p.proposalId,
                  voter: v.voter,
               },
            },
            create: {
               keyId,
               proposalId: p.proposalId,
               voter: v.voter,
               optionIndex: v.optionIndex,
               weight: v.weight,
            },
            update: { optionIndex: v.optionIndex, weight: v.weight },
         });
      }
   }
   console.log(`✓ seeded ${plan.proposals.length} governance proposals`);
}
