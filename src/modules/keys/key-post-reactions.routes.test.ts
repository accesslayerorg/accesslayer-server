import express from 'express';
import request from 'supertest';

const {
   mockFindOwnership,
   mockUpsertReaction,
   mockDeleteManyReaction,
   mockFindManyReaction,
   mockFindFirstKey,
   mockFindFirstPost,
   mockFindManyPosts,
} = {
   mockFindOwnership: jest.fn(),
   mockUpsertReaction: jest.fn(),
   mockDeleteManyReaction: jest.fn(),
   mockFindManyReaction: jest.fn(),
   mockFindFirstKey: jest.fn(),
   mockFindFirstPost: jest.fn(),
   mockFindManyPosts: jest.fn(),
};

jest.mock('../../middlewares/jwt-auth.middleware', () => ({
   requireJwtAuth: (
      req: express.Request & { user?: { wallet: string } },
      _res: express.Response,
      next: express.NextFunction
   ) => {
      req.user = {
         wallet:
            (req.headers['x-test-wallet'] as string) || 'GWALLET_HOLDER',
      };
      next();
   },
}));

jest.mock('../../utils/prisma.utils', () => ({
   prisma: {
      keyOwnership: {
         findUnique: mockFindOwnership,
      },
      keyPostReaction: {
         upsert: mockUpsertReaction,
         deleteMany: mockDeleteManyReaction,
         findMany: mockFindManyReaction,
      },
      creatorProfile: {
         findFirst: mockFindFirstKey,
      },
      creatorPost: {
         findFirst: mockFindFirstPost,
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
      jest.clearAllMocks();
      mockFindFirstKey.mockResolvedValue({ id: 'key-1' });
   });

   it('returns 403 when caller has zero key balance', async () => {
      mockFindOwnership.mockResolvedValue({ balance: 0 });
      const app = buildApp();

      const res = await request(app)
         .post('/keys/key-1/posts/post-1/react')
         .set('x-test-wallet', 'GWALLET_ZERO')
         .send({ emoji: '🔥' });

      expect(res.status).toBe(403);
      expect(mockUpsertReaction).not.toHaveBeenCalled();
   });

   it('stores a reaction and replaces previous emoji for the same wallet and post', async () => {
      mockFindOwnership.mockResolvedValue({ balance: 5 });
      mockFindFirstPost.mockResolvedValue({ id: 'post-1' });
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
      expect(mockFindOwnership).toHaveBeenCalledWith({
         where: {
            ownerAddress_creatorId: {
               ownerAddress: 'GWALLET_HOLDER',
               creatorId: 'key-1',
            },
         },
         select: { balance: true },
      });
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
