import type { SeedContext } from './context';

export async function seedStaking(ctx: SeedContext): Promise<void> {
   const { prisma, plan, creatorIds } = ctx;

   for (const t of plan.stakingTiers) {
      const data = {
         name: t.name,
         lockPeriodSeconds: t.lockPeriodSeconds,
         multiplier: t.multiplier,
      };
      await prisma.stakingMultiplierTier.upsert({
         where: { tier: t.tier },
         create: { tier: t.tier, ...data },
         update: data,
      });
   }

   for (const s of plan.stakes) {
      const data = {
         wallet: s.wallet,
         keyId: creatorIds.get(s.handle) as string,
         amount: s.amount,
         lockPeriodSeconds: s.lockPeriodSeconds,
         lockedAt: s.lockedAt,
         unlocksAt: new Date(s.lockedAt.getTime() + s.lockPeriodSeconds * 1000),
         tier: s.tier,
      };
      await prisma.stakingPosition.upsert({
         where: { id: s.id },
         create: { id: s.id, ...data },
         update: data,
      });
   }
   console.log(`✓ seeded ${plan.stakes.length} staking positions`);
}
