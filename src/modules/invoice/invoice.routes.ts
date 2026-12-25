// src/modules/invoice/invoice.routes.ts
import { Router } from 'express';
import { cacheControl } from '../../middlewares/cache-control.middleware';
import {
   INVOICE_COMPARISON_CACHE_TTL_SECONDS,
   INVOICE_SCHEDULE_CACHE_TTL_SECONDS,
} from './invoice.schemas';
import {
   httpGetInvoiceComparison,
   httpGetInvoiceSchedule,
   httpGetNextInstalment,
} from './invoice.controllers';
import { invoiceProtocolRouter } from './invoice-protocol.routes';
import { invoiceMarketRouter } from './invoice-market.routes';
import { invoiceEarlyIncentiveRouter } from './invoice-early-incentive.routes';
import { invoiceSecondaryPricesRouter } from './invoice-secondary-prices.routes';

const invoiceRouter = Router();

/**
 * GET /invoices/compare?ids=<idA>,<idB>
 *
 * Compare metrics for up to two invoices in a single request. Metrics are
 * grouped by invoice ID and cached for 30 seconds per ID combination.
 */
invoiceRouter.get(
   '/compare',
   cacheControl({
      maxAge: INVOICE_COMPARISON_CACHE_TTL_SECONDS,
      type: 'public',
   }),
   httpGetInvoiceComparison
);

/**
 * GET /invoices/:invoiceId/schedule
 *
 * All instalments for an invoice with request-time status. Cached for 60
 * seconds and invalidated per invoice by the InstalmentPaid indexer (#1177).
 */
invoiceRouter.get(
   '/:invoiceId/schedule',
   cacheControl({
      maxAge: INVOICE_SCHEDULE_CACHE_TTL_SECONDS,
      type: 'public',
   }),
   httpGetInvoiceSchedule
);

/**
 * GET /invoices/:invoiceId/schedule/next
 *
 * The next unpaid instalment for an invoice, or 404 when none remains.
 */
invoiceRouter.get(
   '/:invoiceId/schedule/next',
   cacheControl({
      maxAge: INVOICE_SCHEDULE_CACHE_TTL_SECONDS,
      type: 'public',
   }),
   httpGetNextInstalment
);

invoiceRouter.use(invoiceProtocolRouter);
invoiceRouter.use(invoiceMarketRouter);
invoiceRouter.use(invoiceEarlyIncentiveRouter);
invoiceRouter.use(invoiceSecondaryPricesRouter);

export default invoiceRouter;
