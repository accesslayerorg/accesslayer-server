import { Router } from 'express';
import { z } from 'zod';
import {
   sendSuccess,
   sendValidationError,
   zodIssuesToDetails,
} from '../../utils/api-response.utils';
import {
   getLastSecondaryTradePrice,
   getSecondaryTradePrices,
} from './invoice-secondary-prices.service';

const paramsSchema = z.object({
   invoice_id: z.string().min(1).max(128),
});
const querySchema = z.object({
   limit: z.coerce.number().int().min(1).max(100).default(20),
});

export const invoiceSecondaryPricesRouter = Router();

invoiceSecondaryPricesRouter.get(
   '/:invoice_id/secondary-prices',
   async (req, res, next) => {
      const params = paramsSchema.safeParse(req.params);
      const query = querySchema.safeParse(req.query);
      if (!params.success || !query.success) {
         sendValidationError(
            res,
            'Invalid request',
            zodIssuesToDetails([
               ...(params.success ? [] : params.error.issues),
               ...(query.success ? [] : query.error.issues),
            ])
         );
         return;
      }
      try {
         sendSuccess(
            res,
            await getSecondaryTradePrices(
               params.data.invoice_id,
               query.data.limit
            )
         );
      } catch (error) {
         next(error);
      }
   }
);

invoiceSecondaryPricesRouter.get(
   '/:invoice_id/secondary-prices/last',
   async (req, res, next) => {
      const params = paramsSchema.safeParse(req.params);
      if (!params.success) {
         sendValidationError(
            res,
            'Invalid invoice id',
            zodIssuesToDetails(params.error.issues)
         );
         return;
      }
      try {
         sendSuccess(
            res,
            await getLastSecondaryTradePrice(params.data.invoice_id)
         );
      } catch (error) {
         next(error);
      }
   }
);
