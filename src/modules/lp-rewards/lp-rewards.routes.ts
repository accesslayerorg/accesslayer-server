// src/modules/lp-rewards/lp-rewards.routes.ts
// Key LP reward endpoints (#1196). Mounted under /keys.

import { Router } from 'express';
import {
   ErrorCode,
   sendConflict,
   sendError,
   sendNotFound,
   sendSuccess,
   sendValidationError,
   zodIssuesToDetails,
} from '../../utils/api-response.utils';
import {
   AuthenticatedRequest,
   requireJwtAuth,
   requireWalletParamMatch,
} from '../../middlewares/jwt-auth.middleware';
import {
   keyLpKeyParamsSchema,
   keyLpPositionRegistrationSchema,
   keyLpWalletParamsSchema,
} from './lp-rewards.schemas';
import {
   claimKeyLpRewards,
   ConcurrentClaimError,
   getKeyLpPosition,
   KeyLpPositionAlreadyRegisteredError,
   KeyLpPositionNotFoundError,
   LpRewardsKeyNotFoundError,
   NothingToClaimError,
   registerKeyLpPosition,
} from './lp-rewards.service';

const keyLpRewardsRouter = Router();

/**
 * POST /keys/:keyId/lp
 * Registers a new LP position for the authenticated wallet. Repeated
 * registrations conflict rather than increasing the recorded balance.
 */
keyLpRewardsRouter.post(
   '/:keyId/lp',
   requireJwtAuth,
   async (req, res, next) => {
      const params = keyLpKeyParamsSchema.safeParse(req.params);
      if (!params.success) {
         sendValidationError(
            res,
            'Invalid path parameters',
            zodIssuesToDetails(params.error.issues)
         );
         return;
      }
      const body = keyLpPositionRegistrationSchema.safeParse(req.body);
      if (!body.success) {
         sendValidationError(
            res,
            'Invalid request body',
            zodIssuesToDetails(body.error.issues)
         );
         return;
      }

      const authenticatedWallet = (req as AuthenticatedRequest).user?.wallet;
      if (!authenticatedWallet) {
         sendError(
            res,
            401,
            ErrorCode.UNAUTHORIZED,
            'Authentication required.'
         );
         return;
      }
      if (
         authenticatedWallet.toLowerCase() !== body.data.wallet.toLowerCase()
      ) {
         sendError(
            res,
            401,
            ErrorCode.UNAUTHORIZED,
            'Authenticated wallet does not match the requested wallet.'
         );
         return;
      }

      try {
         const position = await registerKeyLpPosition({
            keyId: params.data.keyId,
            wallet: body.data.wallet,
            lpTokens: body.data.lpTokens,
         });
         sendSuccess(res, position, 201);
      } catch (error) {
         if (error instanceof LpRewardsKeyNotFoundError)
            return sendNotFound(res, 'Key');
         if (error instanceof KeyLpPositionAlreadyRegisteredError) {
            return sendConflict(res, error.message);
         }
         next(error);
      }
   }
);

/**
 * GET /keys/:keyId/lp/:wallet
 * Public. LP position for a wallet: lp_tokens, pool_share_pct,
 * accrued_rewards and claimable (accrued - claimed).
 */
keyLpRewardsRouter.get('/:keyId/lp/:wallet', async (req, res, next) => {
   const params = keyLpWalletParamsSchema.safeParse(req.params);
   if (!params.success) {
      sendValidationError(
         res,
         'Invalid path parameters',
         zodIssuesToDetails(params.error.issues)
      );
      return;
   }
   try {
      sendSuccess(
         res,
         await getKeyLpPosition(params.data.keyId, params.data.wallet)
      );
   } catch (error) {
      if (error instanceof LpRewardsKeyNotFoundError)
         return sendNotFound(res, 'Key');
      if (error instanceof KeyLpPositionNotFoundError)
         return sendNotFound(res, 'LP position');
      next(error);
   }
});

/**
 * POST /keys/:keyId/lp/:wallet/claim
 * Requires a JWT for the same wallet. Reserves the full claimable balance
 * for payout and resets claimable to zero. 409 when nothing is claimable
 * or a concurrent claim won the race.
 */
keyLpRewardsRouter.post(
   '/:keyId/lp/:wallet/claim',
   requireWalletParamMatch('wallet'),
   async (req, res, next) => {
      const params = keyLpWalletParamsSchema.safeParse(req.params);
      if (!params.success) {
         sendValidationError(
            res,
            'Invalid path parameters',
            zodIssuesToDetails(params.error.issues)
         );
         return;
      }
      try {
         sendSuccess(
            res,
            await claimKeyLpRewards(params.data.keyId, params.data.wallet)
         );
      } catch (error) {
         if (error instanceof LpRewardsKeyNotFoundError)
            return sendNotFound(res, 'Key');
         if (error instanceof KeyLpPositionNotFoundError)
            return sendNotFound(res, 'LP position');
         if (
            error instanceof NothingToClaimError ||
            error instanceof ConcurrentClaimError
         ) {
            return sendConflict(res, error.message);
         }
         next(error);
      }
   }
);

export default keyLpRewardsRouter;
