// Social: follows, comments, notification subscriptions and the activity feed.
import type { SeedContext } from './context';

export async function seedSocial(ctx: SeedContext): Promise<void> {
   const { prisma, plan, creatorIds } = ctx;
   const idOf = (handle: string) => creatorIds.get(handle) as string;

   for (const f of plan.follows) {
      const creatorId = idOf(f.handle);
      const key = {
         followerAddress_creatorId: { followerAddress: f.follower, creatorId },
      };
      await prisma.follow.upsert({
         where: key,
         create: { followerAddress: f.follower, creatorId },
         update: {},
      });
      await prisma.walletCreatorFollow.upsert({
         where: {
            walletAddress_creatorId: { walletAddress: f.follower, creatorId },
         },
         create: { walletAddress: f.follower, creatorId },
         update: {},
      });
   }
   for (const handle of creatorIds.keys()) {
      await prisma.creatorProfile.update({
         where: { id: idOf(handle) },
         data: {
            followersCount: plan.follows.filter(f => f.handle === handle)
               .length,
         },
      });
   }

   // Parents are listed before replies, so FK order is satisfied.
   for (const c of plan.comments) {
      const data = {
         keyId: idOf(c.handle),
         author: c.author,
         parentId: c.parentId,
         body: c.body,
         hidden: c.hidden,
         createdAt: c.createdAt,
      };
      await prisma.comment.upsert({
         where: { id: c.id },
         create: { id: c.id, ...data },
         update: data,
      });
   }

   for (const s of plan.pushSubscriptions) {
      const data = {
         wallet: s.wallet,
         keys: { p256dh: 'seed', auth: 'seed' },
         events: s.events,
      };
      await prisma.pushSubscription.upsert({
         where: { endpoint: s.endpoint },
         create: { endpoint: s.endpoint, ...data },
         update: data,
      });
   }

   for (const a of plan.activities) {
      const data = {
         type: a.type,
         actor: a.actor,
         creatorId: idOf(a.handle),
         payload: { quantity: a.amount, seeded: true },
         createdAt: a.createdAt,
      };
      await prisma.activity.upsert({
         where: { id: a.id },
         create: { id: a.id, ...data },
         update: data,
      });
   }
   console.log(
      `✓ seeded ${plan.follows.length} follows, ${plan.comments.length} comments, ${plan.pushSubscriptions.length} notification subscriptions`
   );
}
