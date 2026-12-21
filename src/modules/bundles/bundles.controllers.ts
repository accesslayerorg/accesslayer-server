import type { Request, Response } from 'express';
import type { StellarSignedRequest } from '../../middlewares/stellar-signature.middleware';
import { ErrorCode } from '../../constants/error.constants';
import { sendError, sendSuccess, sendNotFound } from '../../utils/api-response.utils';
import type { CreateBundleBody } from './bundles.schemas';
import {
   BundleExpiredError,
   BundleKeyNotTradeableError,
   BundleNotFoundError,
   BundleNotPurchasableError,
   createBundle,
   getBundleDetails,
   purchaseBundle,
} from './bundles.service';

/** POST /bundles */
export async function httpCreateBundle(
   req: StellarSignedRequest,
   res: Response
): Promise<void> {
   const body = req.body as CreateBundleBody;
   try {
      const bundle = await createBundle({
         keyIds: body.key_ids,
         discountBps: body.discount_bps,
         expiryAt: new Date(body.expiry_at),
         createdBy: req.walletAddress!,
      });
      sendSuccess(res, await getBundleDetails(bundle.id), 201);
   } catch (error) {
      if (error instanceof BundleKeyNotTradeableError) {
         sendError(res, 422, ErrorCode.BUNDLE_KEY_NOT_TRADEABLE, error.message);
         return;
      }
      throw error;
   }
}

/** GET /bundles/:id */
export async function httpGetBundle(req: Request, res: Response): Promise<void> {
   try {
      sendSuccess(res, await getBundleDetails(String(req.params.id)), 200);
   } catch (error) {
      if (error instanceof BundleNotFoundError) {
         sendNotFound(res, 'Bundle');
         return;
      }
      throw error;
   }
}

/** POST /bundles/:id/purchase */
export async function httpPurchaseBundle(
   req: StellarSignedRequest,
   res: Response
): Promise<void> {
   try {
      const result = await purchaseBundle({
         bundleId: String(req.params.id),
         walletAddress: req.walletAddress!,
      });
      sendSuccess(
         res,
         {
            transaction_hash: result.transactionHash,
            total_stroops: result.totalStroops,
         },
         200
      );
   } catch (error) {
      if (error instanceof BundleNotFoundError) {
         sendNotFound(res, 'Bundle');
         return;
      }
      if (error instanceof BundleExpiredError) {
         sendError(res, 410, ErrorCode.BUNDLE_EXPIRED, error.message);
         return;
      }
      if (error instanceof BundleNotPurchasableError) {
         sendError(res, 409, ErrorCode.BUNDLE_NOT_PURCHASABLE, error.message);
         return;
      }
      if (error instanceof BundleKeyNotTradeableError) {
         sendError(res, 422, ErrorCode.BUNDLE_KEY_NOT_TRADEABLE, error.message);
         return;
      }
      throw error;
   }
}
