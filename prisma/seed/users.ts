import bcrypt from 'bcrypt';
import { SEED_EPOCH, SEED_PASSWORD, SEED_USERS } from './plan';
import type { SeedContext } from './context';

export async function seedUsers(ctx: SeedContext): Promise<void> {
   const { prisma, creatorIds } = ctx;
   const passwordHash = await bcrypt.hash(SEED_PASSWORD, 10);

   for (const user of SEED_USERS) {
      const dbUser = await prisma.user.upsert({
         where: { email: user.email },
         create: {
            email: user.email,
            firstName: user.firstName,
            lastName: user.lastName,
            passwordHash,
            emailVerified: true,
            emailVerifiedAt: SEED_EPOCH,
         },
         update: { firstName: user.firstName, lastName: user.lastName },
      });

      await prisma.stellarWallet.upsert({
         where: { userId: dbUser.id },
         create: { userId: dbUser.id, address: user.walletAddress },
         update: { address: user.walletAddress },
      });

      const profile = await prisma.creatorProfile.upsert({
         where: { handle: user.handle },
         create: {
            userId: dbUser.id,
            handle: user.handle,
            displayName: user.displayName,
            bio: user.bio,
            isVerified: user.isVerified,
         },
         update: {
            handle: user.handle,
            displayName: user.displayName,
            bio: user.bio,
            isVerified: user.isVerified,
         },
      });
      creatorIds.set(user.handle, profile.id);
      console.log(`✓ seeded ${user.email} (${user.handle})`);
   }
}
