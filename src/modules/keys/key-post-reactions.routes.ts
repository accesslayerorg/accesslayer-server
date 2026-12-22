import { Router } from 'express';
import { z } from 'zod';
import {
   AuthenticatedRequest,
   requireJwtAuth,
} from '../../middlewares/jwt-auth.middleware';
import {
   sendForbidden,
   sendSuccess,
   sendValidationError,
   zodIssuesToDetails,
} from '../../utils/api-response.utils';
import {
   InsufficientKeyBalanceError,
   listKeyPostsWithReactions,
   reactToKeyPost,
   removeKeyPostReaction,
} from './key-post-reactions.service';

const router = Router();

const reactBodySchema = z.object({
   emoji: z.string().trim().min(1).max(32),
});

/**
 * GET /keys/:id/posts
 * Returns posts for the key's creator with aggregated reaction counts per emoji.
 */
router.get('/:id/posts', async (req, res, next) => {
   try {
      const posts = await listKeyPostsWithReactions(String(req.params.id));
      sendSuccess(res, posts);
   } catch (err) {
      next(err);
   }
});

/**
 * POST /keys/:id/posts/:post_id/react
 * Holder-only endpoint to add or replace a reaction emoji on a post.
 */
router.post(
   '/:id/posts/:post_id/react',
   requireJwtAuth,
   async (req: AuthenticatedRequest, res, next) => {
      const parsed = reactBodySchema.safeParse(req.body);
      if (!parsed.success) {
         sendValidationError(
            res,
            'Invalid reaction payload',
            zodIssuesToDetails(parsed.error.issues)
         );
         return;
      }

      const wallet =
         (req.user as { walletAddress?: string; wallet?: string } | undefined)
            ?.walletAddress ??
         (req.user as { wallet?: string } | undefined)?.wallet;
      if (!wallet) {
         sendForbidden(res, 'Wallet authentication required');
         return;
      }

      try {
         const reaction = await reactToKeyPost({
            keyId: String(req.params.id),
            postId: String(req.params.post_id),
            wallet,
            emoji: parsed.data.emoji,
         });
         sendSuccess(res, reaction);
      } catch (err) {
         if (err instanceof InsufficientKeyBalanceError) {
            sendForbidden(res, err.message);
            return;
         }
         next(err);
      }
   }
);

/**
 * DELETE /keys/:id/posts/:post_id/react
 * Removes the authenticated caller's reaction from a post.
 */
router.delete(
   '/:id/posts/:post_id/react',
   requireJwtAuth,
   async (req: AuthenticatedRequest, res, next) => {
      const wallet =
         (req.user as { walletAddress?: string; wallet?: string } | undefined)
            ?.walletAddress ??
         (req.user as { wallet?: string } | undefined)?.wallet;
      if (!wallet) {
         sendForbidden(res, 'Wallet authentication required');
         return;
      }

      try {
         const removed = await removeKeyPostReaction({
            keyId: String(req.params.id),
            postId: String(req.params.post_id),
            wallet,
         });
         sendSuccess(res, { removed });
      } catch (err) {
         next(err);
      }
   }
);

export default router;
