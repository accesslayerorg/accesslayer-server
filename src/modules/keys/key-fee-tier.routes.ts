import { Router, Request, Response, NextFunction } from 'express';
import {
   sendSuccess,
   sendValidationError,
   zodIssuesToDetails,
} from '../../utils/api-response.utils';
import { keyFeeTierQuerySchema } from './key-fee-tier.schemas';
import { getKeyFeeTier } from './key-fee-tier.service';

export const keyFeeTierRouter = Router();

/**
 * GET /v1/keys/:keyId/fee-tier?wallet=
 * Returns the wallet's active fee tier for the key based on its rolling 24h
 * traded volume: fee_bps, tier_index, volume_24h and volume_to_next_tier
 * (null at the highest tier). Cached per wallet+key for 60s.
 */
keyFeeTierRouter.get(
   '/:keyId/fee-tier',
   async (req: Request, res: Response, next: NextFunction) => {
      const keyId = String(req.params.keyId ?? '').trim();
      if (!keyId) {
         sendValidationError(res, 'keyId is required');
         return;
      }

      const query = keyFeeTierQuerySchema.safeParse(req.query);
      if (!query.success) {
         sendValidationError(
            res,
            'Invalid fee tier query parameters',
            zodIssuesToDetails(query.error.issues)
         );
         return;
      }

      try {
         const result = await getKeyFeeTier(keyId, query.data.wallet);
         sendSuccess(res, result, 200);
      } catch (error) {
         next(error);
      }
   }
);

export default keyFeeTierRouter;
