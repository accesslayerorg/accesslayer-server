import { Router } from 'express';
import { requireStellarSignature } from '../../middlewares/stellar-signature.middleware';
import { validateBody } from '../../middlewares/validate-body.middleware';
import { idempotencyMiddleware } from '../../middlewares/idempotency.middleware';
import { platformPauseGuard } from '../../middlewares/platform-pause.middleware';
import { createBundleSchema } from './bundles.schemas';
import {
   httpCreateBundle,
   httpGetBundle,
   httpPurchaseBundle,
} from './bundles.controllers';

const bundlesRouter = Router();

/**
 * POST /bundles
 *
 * Creates a bundle offer from `key_ids` with a combined `discount_bps` and an
 * `expiry_at`. Every key must be active and tradeable, or the request is
 * rejected with 422 and the offending ids.
 */
bundlesRouter.post(
   '/',
   platformPauseGuard(),
   requireStellarSignature(),
   validateBody(createBundleSchema),
   httpCreateBundle
);

/**
 * GET /bundles/:id
 *
 * Bundle details with a per-key gross and discounted price and the combined
 * total. Prices are read from the curve at call time, so they move with
 * supply. A bundle past its expiry reads as `expired` even before the sweep
 * job has run.
 */
bundlesRouter.get('/:id', httpGetBundle);

/**
 * POST /bundles/:id/purchase
 *
 * Buys every key in the bundle in one on-chain settlement, so the purchase
 * either applies in full or not at all. Returns 410 BundleExpired past the
 * expiry and 409 once a bundle has been bought.
 */
bundlesRouter.post(
   '/:id/purchase',
   platformPauseGuard(),
   requireStellarSignature(),
   idempotencyMiddleware(),
   httpPurchaseBundle
);

export default bundlesRouter;
