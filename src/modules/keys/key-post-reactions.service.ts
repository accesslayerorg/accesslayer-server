import { MAX_PAGE_SIZE } from '../../constants/pagination.constants';
import { prisma } from '../../utils/prisma.utils';

export class InsufficientKeyBalanceError extends Error {
   constructor(keyId: string, wallet: string) {
      super(`Wallet ${wallet} holds zero balance for key ${keyId}`);
      this.name = 'InsufficientKeyBalanceError';
   }
}

export class KeyNotFoundError extends Error {
   constructor(keyId: string) {
      super(`Key ${keyId} not found`);
      this.name = 'KeyNotFoundError';
   }
}

export class KeyPostNotFoundError extends Error {
   constructor(postId: string) {
      super(`Post ${postId} not found`);
      this.name = 'KeyPostNotFoundError';
   }
}

export interface ReactToPostInput {
   keyId: string;
   postId: string;
   wallet: string;
   emoji: string;
}

async function resolveCreatorId(keyId: string): Promise<string | null> {
   const key = await prisma.creatorProfile.findFirst({
      where: { OR: [{ id: keyId }, { handle: keyId }] },
      select: { id: true },
   });
   return key?.id ?? null;
}

export async function getHolderKeyBalance(
   keyId: string,
   wallet: string
): Promise<bigint> {
   const creatorId = await resolveCreatorId(keyId);
   if (!creatorId) {
      return 0n;
   }

   const ownership = await prisma.keyOwnership.findUnique({
      where: {
         ownerAddress_creatorId: {
            ownerAddress: wallet,
            creatorId,
         },
      },
      select: { balance: true },
   });

   if (!ownership) {
      return 0n;
   }

   return BigInt(Math.trunc(Number(ownership.balance)));
}

export async function reactToKeyPost(input: ReactToPostInput) {
   const creatorId = await resolveCreatorId(input.keyId);
   if (!creatorId) {
      throw new KeyNotFoundError(input.keyId);
   }

   const balance = await getHolderKeyBalance(creatorId, input.wallet);
   if (balance <= 0n) {
      throw new InsufficientKeyBalanceError(input.keyId, input.wallet);
   }

   const post = await prisma.creatorPost.findFirst({
      where: { id: input.postId, creatorId },
      select: { id: true },
   });
   if (!post) {
      throw new KeyPostNotFoundError(input.postId);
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
         keyId: creatorId,
      },
      create: {
         keyId: creatorId,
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
   const creatorId = await resolveCreatorId(input.keyId);
   if (!creatorId) {
      return false;
   }

   const result = await prisma.keyPostReaction.deleteMany({
      where: {
         keyId: creatorId,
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

   const rows = await prisma.keyPostReaction.groupBy({
      by: ['postId', 'emoji'],
      where: {
         keyId,
         postId: { in: postIds },
      },
      _count: { _all: true },
   });

   for (const row of rows) {
      const existing = counts.get(row.postId) ?? {};
      existing[row.emoji] = row._count._all;
      counts.set(row.postId, existing);
   }

   return counts;
}

export async function listKeyPostsWithReactions(keyId: string) {
   const creatorId = await resolveCreatorId(keyId);
   if (!creatorId) {
      return [];
   }

   const posts = await prisma.creatorPost.findMany({
      where: { creatorId },
      orderBy: { createdAt: 'desc' },
      take: MAX_PAGE_SIZE,
   });

   const postIds = posts.map(p => p.id);
   const reactionCounts = await getReactionCountsByPost(creatorId, postIds);

   return posts.map(post => ({
      ...post,
      reactions: reactionCounts.get(post.id) ?? {},
   }));
}
