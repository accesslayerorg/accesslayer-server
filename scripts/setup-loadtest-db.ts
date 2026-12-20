import { prisma } from '../src/utils/prisma.utils';

/** Provision PostgreSQL objects that Prisma's schema push cannot represent. */
async function setupLoadTestDatabase(): Promise<void> {
   await prisma.$executeRawUnsafe(`
      ALTER TABLE "CreatorProfile"
      ADD COLUMN IF NOT EXISTS "search_vector" tsvector
      GENERATED ALWAYS AS (
         setweight(to_tsvector('english', coalesce("displayName", '')), 'A') ||
         setweight(to_tsvector('english', coalesce("bio", '')), 'B')
      ) STORED
   `);
   await prisma.$executeRawUnsafe(`
      CREATE INDEX IF NOT EXISTS "CreatorProfile_search_vector_idx"
      ON "CreatorProfile" USING GIN ("search_vector")
   `);
}

setupLoadTestDatabase()
   .then(() => prisma.$disconnect())
   .catch(async (error: unknown) => {
      console.error('Failed to provision load-test database:', error);
      await prisma.$disconnect();
      process.exitCode = 1;
   });
