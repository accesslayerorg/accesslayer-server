// src/modules/admin/admin-monitoring.routes.ts
import { Router } from 'express';
import { z } from 'zod';
import {
   adminGuard,
   type AdminRequest,
} from '../../middlewares/admin-guard.middleware';
import {
   sendNotFound,
   sendSuccess,
   sendValidationError,
   zodIssuesToDetails,
} from '../../utils/api-response.utils';
import { logger } from '../../utils/logger.utils';
import { safeIntParam } from '../../utils/query.utils';
import {
   analyticsWindowQuerySchema,
   getPlatformAnalytics,
} from '../keys/key-analytics.service';
import { getFlaggedSessions } from './session-security.service';
import { flashLoanViolationsQuerySchema } from './flash-loan-violations.schemas';
import { getFlashLoanViolations } from './flash-loan-violations.service';
import {
   sellBlocksQuerySchema,
   sellBlocksSummaryQuerySchema,
} from './sell-blocks.schemas';
import { getSellBlocks, getSellBlocksSummary } from './sell-blocks.service';
import { getProtocolLpOverview } from './lp-overview.service';
import { getKeySnapshot, KeySnapshotNotFoundError } from './key-snapshot.service';

const securityFlagsQuerySchema = z.object({
   limit: safeIntParam({
      defaultValue: 50,
      min: 1,
      max: 100,
      label: 'Limit',
   }),
   offset: safeIntParam({
      defaultValue: 0,
      min: 0,
      max: Number.MAX_SAFE_INTEGER,
      label: 'Offset',
   }),
   wallet: z.string().trim().min(1).optional(),
   reason: z
      .enum(['NEW_IP_FOR_WALLET', 'HIGH_REQUEST_RATE', 'UNUSUAL_HOUR_ACCESS'])
      .optional(),
});

const adminMonitoringRouter = Router();

adminMonitoringRouter.get(
   '/security/flags',
   adminGuard,
   async (req: AdminRequest, res, next) => {
      const parsed = securityFlagsQuerySchema.safeParse(req.query);
      if (!parsed.success) {
         sendValidationError(
            res,
            'Invalid security flags query',
            zodIssuesToDetails(parsed.error.issues)
         );
         return;
      }

      try {
         sendSuccess(res, await getFlaggedSessions(parsed.data));
      } catch (error) {
         logger.error({ error }, 'Security flags lookup failed');
         next(error);
      }
   }
);

adminMonitoringRouter.get(
   '/flash-loan-violations',
   adminGuard,
   async (req: AdminRequest, res, next) => {
      const parsed = flashLoanViolationsQuerySchema.safeParse(req.query);
      if (!parsed.success) {
         sendValidationError(
            res,
            'Invalid flash loan violations query',
            zodIssuesToDetails(parsed.error.issues)
         );
         return;
      }

      try {
         sendSuccess(res, await getFlashLoanViolations(parsed.data));
      } catch (error) {
         logger.error({ error }, 'Flash loan violations lookup failed');
         next(error);
      }
   }
);

adminMonitoringRouter.get(
   '/sell-blocks',
   adminGuard,
   async (req: AdminRequest, res, next) => {
      const parsed = sellBlocksQuerySchema.safeParse(req.query);
      if (!parsed.success) {
         sendValidationError(
            res,
            'Invalid sell blocks query',
            zodIssuesToDetails(parsed.error.issues)
         );
         return;
      }

      try {
         sendSuccess(res, await getSellBlocks(parsed.data));
      } catch (error) {
         logger.error({ error }, 'Sell blocks lookup failed');
         next(error);
      }
   }
);

adminMonitoringRouter.get(
   '/sell-blocks/summary',
   adminGuard,
   async (req: AdminRequest, res, next) => {
      const parsed = sellBlocksSummaryQuerySchema.safeParse(req.query);
      if (!parsed.success) {
         sendValidationError(
            res,
            'Invalid sell blocks summary query',
            zodIssuesToDetails(parsed.error.issues)
         );
         return;
      }

      try {
         sendSuccess(res, await getSellBlocksSummary(parsed.data));
      } catch (error) {
         logger.error({ error }, 'Sell blocks summary failed');
         next(error);
      }
   }
);

adminMonitoringRouter.get(
   '/analytics',
   adminGuard,
   async (req: AdminRequest, res, next) => {
      const parsed = analyticsWindowQuerySchema.safeParse(req.query);
      if (!parsed.success) {
         sendValidationError(
            res,
            'Invalid analytics query',
            zodIssuesToDetails(parsed.error.issues)
         );
         return;
      }
      try {
         sendSuccess(res, await getPlatformAnalytics(parsed.data));
      } catch (error) {
         logger.error({ error }, 'Platform analytics failed');
         next(error);
      }
   }
);

adminMonitoringRouter.get(
   '/lp-overview',
   adminGuard,
   async (_req: AdminRequest, res, next) => {
      try {
         sendSuccess(res, await getProtocolLpOverview());
      } catch (error) {
         logger.error({ error }, 'LP overview failed');
         next(error);
      }
   }
);

adminMonitoringRouter.get(
   '/keys/:keyId/snapshot',
   adminGuard,
   async (req: AdminRequest, res, next) => {
      try {
         const keyId = String(req.params.keyId);
         const snapshot = await getKeySnapshot(keyId);
         sendSuccess(res, snapshot);
      } catch (error) {
         if (error instanceof KeySnapshotNotFoundError) {
            sendNotFound(res, 'Key');
            return;
         }
         logger.error(
            { error, keyId: req.params.keyId },
            'Key snapshot failed'
         );
         next(error);
      }
   }
);

export default adminMonitoringRouter;
