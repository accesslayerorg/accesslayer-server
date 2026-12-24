import express from 'express';
import request from 'supertest';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const {
   mockFindHolding,
   mockUpsertReaction,
   mockDeleteManyReaction,
   mockFindManyReaction,
   mockFindUniqueKey,
   mockFindManyPosts,
} = vi.hoisted(() => ({
   mockFindHolding: vi.fn(),
   mockUpsertReaction: vi.fn(),
   mockDeleteManyReaction: vi.fn(),
   mockFindManyReaction: vi.fn(),
   mockFindUniqueKey: vi.fn(),
   mockFindManyPosts: vi.fn(),
}));

vi.mock('../../middlewares/jwt-auth.middleware', () => ({
   requireJwtAuth: (
      req: express.Request & { user?: { walletAddress: string } },
      _res: express.Response,
      next: express.NextFunction
   ) => {
      req.user = {
         walletAddress:
            (req.headers['x-test-wallet'] as string) || 'GWALLET_HOLDER',
      };
      next();
   },
}));

vi.mock('../../utils/prisma.utils', () => ({
   prisma: {
      keyHolding: {
         findFirst: mockFindHolding,
      },
      keyPostReaction: {
         upsert: mockUpsertReaction,
         deleteMany: mockDeleteManyReaction,
         findMany: mockFindManyReaction,
      },
      creatorKey: {
         findUnique: mockFindUniqueKey,
      },
      creatorPost: {
         findMany: mockFindManyPosts,
      },
   },
}));

import keyPostReactionsRouter from './key-post-reactions.routes';

function buildApp() {
   const app = express();
   app.use(express.json());
   app.use('/keys', keyPostReactionsRouter);
   return app;
}

describe('Key post reactions routes', () => {
   beforeEach(() => {
      vi.clearAllMocks();
   });

   it('returns 403 when caller has zero key balance', async () => {
      mockFindHolding.mockResolvedValue({ balance: 0n });
      const app = buildApp();

      const res = await request(app)
         .post('/keys/key-1/posts/post-1/react')
         .set('x-test-wallet', 'GWALLET_ZERO')
         .send({ emoji: '🔥' });

      expect(res.status).toBe(403);
      expect(mockUpsertReaction).not.toHaveBeenCalled();
   });

   it('stores a reaction and replaces previous emoji for the same wallet and post', async () => {
      mockFindHolding.mockResolvedValue({ balance: 5n });
      mockUpsertReaction.mockResolvedValue({
         id: 'rxn-1',
         keyId: 'key-1',
         postId: 'post-1',
         wallet: 'GWALLET_HOLDER',
         emoji: '🚀',
      });
      const app = buildApp();

      const res = await request(app)
         .post('/keys/key-1/posts/post-1/react')
         .set('x-test-wallet', 'GWALLET_HOLDER')
         .send({ emoji: '🚀' });

      expect(res.status).toBe(200);
      expect(mockUpsertReaction).toHaveBeenCalledWith({
         where: {
            wallet_postId: {
               wallet: 'GWALLET_HOLDER',
               postId: 'post-1',
            },
         },
         update: {
            emoji: '🚀',
            keyId: 'key-1',
         },
         create: {
            keyId: 'key-1',
            postId: 'post-1',
            wallet: 'GWALLET_HOLDER',
            emoji: '🚀',
         },
      });
   });

   it('aggregates reaction counts per emoji in GET /keys/:id/posts', async () => {
      mockFindUniqueKey.mockResolvedValue({ creatorId: 'creator-1' });
      mockFindManyPosts.mockResolvedValue([
         { id: 'post-1', title: 'Hello' },
         { id: 'post-2', title: 'World' },
      ]);
      mockFindManyReaction.mockResolvedValue([
         { postId: 'post-1', emoji: '🔥' },
         { postId: 'post-1', emoji: '🔥' },
         { postId: 'post-1', emoji: '🚀' },
      ]);
      const app = buildApp();

      const res = await request(app).get('/keys/key-1/posts');

      expect(res.status).toBe(200);
      expect(res.body.data).toEqual([
         { id: 'post-1', title: 'Hello', reactions: { '🔥': 2, '🚀': 1 } },
         { id: 'post-2', title: 'World', reactions: {} },
      ]);
   });

   it('removes a reaction via DELETE /keys/:id/posts/:post_id/react', async () => {
      mockDeleteManyReaction.mockResolvedValue({ count: 1 });
      const app = buildApp();

      const res = await request(app)
         .delete('/keys/key-1/posts/post-1/react')
         .set('x-test-wallet', 'GWALLET_HOLDER');

      expect(res.status).toBe(200);
      expect(res.body.data).toEqual({ removed: true });
      expect(mockDeleteManyReaction).toHaveBeenCalledWith({
         where: {
            keyId: 'key-1',
            postId: 'post-1',
            wallet: 'GWALLET_HOLDER',
         },
      });
   });
});
