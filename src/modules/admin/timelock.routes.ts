// src/modules/admin/timelock.routes.ts
import { Router } from 'express';
import {
   adminGuard,
   type AdminRequest,
} from '../../middlewares/admin-guard.middleware';
import {
   sendError,
   sendNotFound,
   sendSuccess,
   sendValidationError,
   zodIssuesToDetails,
} from '../../utils/api-response.utils';
import { ErrorCode } from '../../constants/error.constants';
import { logger } from '../../utils/logger.utils';
import {
   lockupDurationSchema,
   protocolFeeSchema,
   timelockProposeSchema,
} from './timelock.schemas';
import {
   cancelTimelockProposal,
   executeTimelockProposal,
   listPendingTimelockActions,
   listTimelockHistory,
   listTimelockProposals,
   proposeProtocolFeeUpdate,
   proposeProtocolLockupUpdate,
   proposeTimelockAction,
   TimelockInvalidStateError,
   TimelockNotFoundError,
} from './timelock.service';

export function createTimelockRouter(options?: {
   onProtocolFeeProposed?: () => Promise<void>;
}): Router {
   const timelockRouter = Router();

timelockRouter.post(
   '/protocol/fee',
   adminGuard,
   async (req: AdminRequest, res, next) => {
      const parsed = protocolFeeSchema.safeParse(req.body);
      if (!parsed.success) {
         const firstMessage =
            parsed.error.issues[0]?.message ?? 'Invalid request body';
         sendError(res, 422, ErrorCode.UNPROCESSABLE_ENTITY, firstMessage);
         return;
      }

      try {
         const result = await proposeProtocolFeeUpdate(
            parsed.data,
            req.adminId || 'unknown',
            options?.onProtocolFeeProposed
         );
         sendSuccess(res, result);
      } catch (error) {
         next(error);
      }
   }
);

timelockRouter.post(
   '/protocol/lockup',
   adminGuard,
   async (req: AdminRequest, res, next) => {
      try {
         const parsed = lockupDurationSchema.safeParse(req.body);
         if (!parsed.success) {
            sendError(
               res,
               422,
               ErrorCode.VALIDATION_ERROR,
               'Invalid request body',
               zodIssuesToDetails(parsed.error.issues)
            );
            return;
         }

         const result = await proposeProtocolLockupUpdate(
            parsed.data.durationSeconds,
            req.adminId || 'unknown'
         );
         sendSuccess(res, result, 201);
      } catch (error) {
         logger.error({ error }, 'Protocol lockup proposal failed');
         next(error);
      }
   }
);

timelockRouter.get(
   '/timelock/pending',
   adminGuard,
   async (_req: AdminRequest, res, next) => {
      try {
         sendSuccess(res, await listPendingTimelockActions());
      } catch (error) {
         logger.error({ error }, 'Failed to list pending timelock actions');
         next(error);
      }
   }
);

timelockRouter.get(
   '/timelock/history',
   adminGuard,
   async (_req: AdminRequest, res, next) => {
      try {
         sendSuccess(res, await listTimelockHistory());
      } catch (error) {
         logger.error({ error }, 'Failed to list timelock action history');
         next(error);
      }
   }
);

timelockRouter.post(
   '/timelock/propose',
   adminGuard,
   async (req: AdminRequest, res, next) => {
      try {
         const parsed = timelockProposeSchema.safeParse(req.body);
         if (!parsed.success) {
            sendValidationError(
               res,
               'Invalid request body',
               zodIssuesToDetails(parsed.error.issues)
            );
            return;
         }

         const result = await proposeTimelockAction(
            parsed.data,
            req.adminId || 'unknown'
         );
         sendSuccess(res, result, 201);
      } catch (error) {
         logger.error({ error }, 'Timelock propose failed');
         next(error);
      }
   }
);

timelockRouter.post(
   '/timelock/:proposalId/execute',
   adminGuard,
   async (req: AdminRequest, res, next) => {
      try {
         const result = await executeTimelockProposal(
            String(req.params.proposalId),
            req.adminId || 'unknown'
         );
         sendSuccess(res, result);
      } catch (error) {
         if (error instanceof TimelockNotFoundError) {
            sendNotFound(res, 'Timelock proposal');
            return;
         }
         if (error instanceof TimelockInvalidStateError) {
            sendError(res, 400, ErrorCode.BAD_REQUEST, error.message);
            return;
         }
         logger.error(
            { error, proposalId: req.params.proposalId },
            'Timelock execute failed'
         );
         next(error);
      }
   }
);

timelockRouter.post(
   '/timelock/:proposalId/cancel',
   adminGuard,
   async (req: AdminRequest, res, next) => {
      try {
         const result = await cancelTimelockProposal(
            String(req.params.proposalId),
            req.adminId || 'unknown'
         );
         sendSuccess(res, result);
      } catch (error) {
         if (error instanceof TimelockNotFoundError) {
            sendNotFound(res, 'Timelock proposal');
            return;
         }
         if (error instanceof TimelockInvalidStateError) {
            sendError(res, 400, ErrorCode.BAD_REQUEST, error.message);
            return;
         }
         logger.error(
            { error, proposalId: req.params.proposalId },
            'Timelock cancel failed'
         );
         next(error);
      }
   }
);

timelockRouter.get(
   '/timelock/proposals',
   adminGuard,
   async (_req: AdminRequest, res, next) => {
      try {
         sendSuccess(res, await listTimelockProposals());
      } catch (error) {
         logger.error({ error }, 'Failed to list timelock proposals');
         next(error);
      }
   }
);

   return timelockRouter;
}

export default createTimelockRouter();
