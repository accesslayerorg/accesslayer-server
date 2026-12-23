// src/modules/invoice/invoice.controllers.ts
import { AsyncController } from '../../types/auth.types';
import {
   sendNotFound,
   sendSuccess,
   sendValidationError,
   zodIssuesToDetails,
} from '../../utils/api-response.utils';
import {
   InvoiceComparisonQuerySchema,
   MAX_COMPARABLE_INVOICES,
   parseInvoiceIds,
} from './invoice.schemas';
import { getInvoiceComparison, InvoiceNotFoundError } from './invoice.service';
import {
   getInvoiceSchedule,
   getNextInstalment,
} from './invoice-schedule.service';

/**
 * GET /invoices/compare?ids=<idA>,<idB>
 *
 * Returns comparison metrics for up to {@link MAX_COMPARABLE_INVOICES}
 * invoices, grouped by invoice ID. Responses are served from the 30s
 * comparison cache keyed by the requested ID combination.
 */
export const httpGetInvoiceComparison: AsyncController = async (
   req,
   res,
   next
) => {
   const parsed = InvoiceComparisonQuerySchema.safeParse(req.query);
   if (!parsed.success) {
      return sendValidationError(
         res,
         'Invalid query parameters',
         zodIssuesToDetails(parsed.error.issues)
      );
   }

   const ids = parseInvoiceIds(parsed.data.ids);

   if (ids.length === 0) {
      return sendValidationError(res, 'Invalid query parameters', [
         { field: 'ids', message: 'At least one invoice ID is required' },
      ]);
   }

   if (ids.length > MAX_COMPARABLE_INVOICES) {
      return sendValidationError(
         res,
         `Maximum ${MAX_COMPARABLE_INVOICES} invoice IDs allowed`,
         [
            {
               field: 'ids',
               message: `Maximum ${MAX_COMPARABLE_INVOICES} invoice IDs allowed, received ${ids.length}`,
            },
         ]
      );
   }

   try {
      const comparison = await getInvoiceComparison(ids);
      return sendSuccess(res, comparison);
   } catch (error) {
      if (error instanceof InvoiceNotFoundError) {
         return sendNotFound(res, 'Invoice');
      }
      return next(error);
   }
};

/**
 * GET /invoices/:invoiceId/schedule
 *
 * Returns every instalment for the invoice with its amount, due date, paid
 * timestamp and request-time status (PAID / OVERDUE / PENDING). Responses are
 * served from the 60s schedule cache that the indexer invalidates per invoice.
 */
export const httpGetInvoiceSchedule: AsyncController = async (
   req,
   res,
   next
) => {
   try {
      const schedule = await getInvoiceSchedule(String(req.params.invoiceId));
      return sendSuccess(res, schedule);
   } catch (error) {
      if (error instanceof InvoiceNotFoundError) {
         return sendNotFound(res, 'Invoice');
      }
      return next(error);
   }
};

/**
 * GET /invoices/:invoiceId/schedule/next
 *
 * Returns the next unpaid instalment for the invoice. Responds 404 when the
 * invoice does not exist or every instalment has already been paid.
 */
export const httpGetNextInstalment: AsyncController = async (
   req,
   res,
   next
) => {
   try {
      const nextInstalment = await getNextInstalment(
         String(req.params.invoiceId)
      );
      if (!nextInstalment) {
         return sendNotFound(res, 'Next instalment');
      }
      return sendSuccess(res, nextInstalment);
   } catch (error) {
      if (error instanceof InvoiceNotFoundError) {
         return sendNotFound(res, 'Invoice');
      }
      return next(error);
   }
};
