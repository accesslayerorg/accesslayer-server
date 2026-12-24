import { prisma } from '../../utils/prisma.utils';

export class InsufficientKeyBalanceError extends Error {
   constructor(keyId: string, wallet: string) {
      super(`Wallet ${wallet} holds zero balance for key ${keyId}`);
      this.name = 'InsufficientKeyBalanceError';
   }
}

export interface ReactToPostInput {
   keyId: string;
   postId: string;
   wallet: string;
   emoji: string;
}

export async function getHolderKeyBalance(
   keyId: string,
   wallet: string
): Promise<bigint> {
   const prismaAny = prisma as unknown as {
      keyHolding?: {
         findFirst: (args: {
            where: { keyId: string; walletAddress: string };
            select: { balance: boolean };
         }) => Promise<{ balance: bigint | number | string } | null>;
      };
   };

   if (!prismaAny.keyHolding) {
      return 0n;
   }

   const holding = await prismaAny.keyHolding.findFirst({
      where: { keyId, walletAddress: wallet },
      select: { balance: true },
   });

   if (!holding) {
      return 0n;
   }

   return BigInt(holding.balance);
}

export async function reactToKeyPost(input: ReactToPostInput) {
   const balance = await getHolderKeyBalance(input.keyId, input.wallet);
   if (balance <= 0n) {
      throw new InsufficientKeyBalanceError(input.keyId, input.wallet);
   }

   return prisma.keyPostReaction.upsert({
      where: {
         wallet_postId: {
            wallet: input.wallet,
            postId: input.postId,
         },
      },
      update: {
         emoji: input.emoji,
         keyId: input.keyId,
      },
      create: {
         keyId: input.keyId,
         postId: input.postId,
         wallet: input.wallet,
         emoji: input.emoji,
      },
   });
}

export async function removeKeyPostReaction(input: {
   keyId: string;
   postId: string;
   wallet: string;
}): Promise<boolean> {
   const result = await prisma.keyPostReaction.deleteMany({
      where: {
         keyId: input.keyId,
         postId: input.postId,
         wallet: input.wallet,
      },
   });
   return result.count > 0;
}

export async function getReactionCountsByPost(
   keyId: string,
   postIds: string[]
): Promise<Map<string, Record<string, number>>> {
   const counts = new Map<string, Record<string, number>>();
   if (postIds.length === 0) {
      return counts;
   }

   const rows = await prisma.keyPostReaction.findMany({
      where: {
         keyId,
         postId: { in: postIds },
      },
      select: {
         postId: true,
         emoji: true,
      },
   });

   for (const row of rows) {
      const existing = counts.get(row.postId) ?? {};
      existing[row.emoji] = (existing[row.emoji] ?? 0) + 1;
      counts.set(row.postId, existing);
   }

   return counts;
}

export async function listKeyPostsWithReactions(keyId: string) {
   const prismaAny = prisma as unknown as {
      creatorKey?: {
         findUnique: (args: {
            where: { id: string };
            select: { creatorId: boolean };
         }) => Promise<{ creatorId: string } | null>;
      };
   };

   const key = prismaAny.creatorKey
      ? await prismaAny.creatorKey.findUnique({
           where: { id: keyId },
           select: { creatorId: true },
        })
      : null;

   if (!key) {
      return [];
   }

   const posts = await prisma.creatorPost.findMany({
      where: { creatorId: key.creatorId },
      orderBy: { createdAt: 'desc' },
   });

   const postIds = posts.map(p => p.id);
   const reactionCounts = await getReactionCountsByPost(keyId, postIds);

   return posts.map(post => ({
      ...post,
      reactions: reactionCounts.get(post.id) ?? {},
   }));
}
