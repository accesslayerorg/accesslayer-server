import { PrismaClient } from '@prisma/client';
import { assertNotProduction } from './guard';
import { buildSeedPlan } from './plan';
import type { SeedContext } from './context';
import { seedUsers } from './users';
import { seedKeys } from './keys';
import { seedSocial } from './social';
import { seedStaking } from './staking';
import { seedGovernance } from './governance';
import { seedReferrals } from './referrals';

export async function runSeed(): Promise<void> {
   assertNotProduction();
   const prisma = new PrismaClient();
   try {
      const ctx: SeedContext = {
         prisma,
         plan: buildSeedPlan(),
         creatorIds: new Map(),
      };
      await seedUsers(ctx);
      await seedKeys(ctx);
      await seedSocial(ctx);
      await seedStaking(ctx);
      await seedGovernance(ctx);
      await seedReferrals(ctx);
   } finally {
      await prisma.$disconnect();
   }
}
