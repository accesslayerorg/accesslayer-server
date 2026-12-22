import { Router, Response, NextFunction } from 'express';
import { requireJwtAuth } from '../../middlewares/jwt-auth.middleware';
import { requireDisclosure } from '../../middlewares/require-disclosure.middleware';
import {
   sendSuccess,
   sendValidationError,
   zodIssuesToDetails,
} from '../../utils/api-response.utils';
import { createBundleSchema, purchaseBundleSchema } from './bundle.schemas';
import {
   BundleError,
   createBundle,
   purchaseBundle,
   readBundle,
} from './bundle.service';

const router = Router();
function handleError(error: unknown, res: Response, next: NextFunction) {
   if (error instanceof BundleError) {
      res.status(error.status).json({
         success: false,
         error: { code: error.code, message: error.message },
      });
   } else next(error);
}

router.post('/', requireJwtAuth, async (req, res, next) => {
   const parsed = createBundleSchema.safeParse(req.body);
   if (!parsed.success)
      return sendValidationError(
         res,
         'Invalid bundle',
         zodIssuesToDetails(parsed.error.issues)
      );
   try {
      sendSuccess(res, await createBundle(parsed.data, req.user!.wallet), 201);
   } catch (error) {
      handleError(error, res, next);
   }
});
router.get('/:id', async (req, res, next) => {
   try {
      sendSuccess(res, await readBundle(req.params.id));
   } catch (error) {
      handleError(error, res, next);
   }
});
router.post(
   '/:id/purchase',
   requireJwtAuth,
   requireDisclosure(),
   async (req, res, next) => {
      if (typeof req.params.id !== 'string') {
         return sendValidationError(res, 'Invalid bundle ID');
      }
      const parsed = purchaseBundleSchema.safeParse(req.body);
      if (!parsed.success)
         return sendValidationError(
            res,
            'Invalid purchase',
            zodIssuesToDetails(parsed.error.issues)
         );
      try {
         const result = await purchaseBundle(
            req.params.id,
            req.user!.wallet,
            parsed.data.transaction_xdr
         );
         sendSuccess(res, result, result.status === 'purchasing' ? 202 : 200);
      } catch (error) {
         handleError(error, res, next);
      }
   }
);

export default router;
