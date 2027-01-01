import type { PrismaClient } from '@prisma/client';
import type { SeedPlan } from './plan';

/** Shared state handed to every domain seeder. */
export interface SeedContext {
   prisma: PrismaClient;
   plan: SeedPlan;
   /** creator handle -> CreatorProfile.id */
   creatorIds: Map<string, string>;
}
