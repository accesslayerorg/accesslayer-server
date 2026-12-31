// src/modules/admin/admin-controls.routes.ts
import { Router } from 'express';
import {
   adminGuard,
   type AdminRequest,
} from '../../middlewares/admin-guard.middleware';
import {
   requireKeyCreator,
   type AuthenticatedRequest,
} from '../../middlewares/jwt-auth.middleware';
import {
   sendConflict,
   sendError,
   sendForbidden,
   sendNotFound,
   sendSuccess,
   sendValidationError,
   zodIssuesToDetails,
} from '../../utils/api-response.utils';
import { ErrorCode } from '../../constants/error.constants';
import { logger } from '../../utils/logger.utils';
import {
   circuitBreakerSchema,
   createVestingSchema,
   supplyCapSchema,
} from './admin-controls.schemas';
import {
   AdminControlConflictError,
   AdminControlForbiddenError,
   AdminControlNotFoundError,
   approveKeyPause,
   createVestingSchedule,
   proposeKeyPause,
   setKeySupplyCap,
   updateKeyCircuitBreaker,
} from './admin-controls.service';

const adminControlsRouter = Router();

adminControlsRouter.post(
   '/vesting',
   adminGuard,
   async (req: AdminRequest, res, next) => {
      const parsed = createVestingSchema.safeParse(req.body);
      if (!parsed.success) {
         const firstMessage =
            parsed.error.issues[0]?.message ?? 'Invalid request body';
         sendError(res, 422, ErrorCode.UNPROCESSABLE_ENTITY, firstMessage);
         return;
      }

      try {
         const result = await createVestingSchedule(
            parsed.data,
            req.adminId || 'unknown'
         );
         sendSuccess(res, result);
      } catch (error) {
         next(error);
      }
   }
);

adminControlsRouter.post(
   '/creator/:keyId/supply-cap',
   requireKeyCreator('keyId'),
   async (req: AuthenticatedRequest, res, next) => {
      try {
         const keyId = String(req.params.keyId);
         const parsed = supplyCapSchema.safeParse(req.body);
         if (!parsed.success) {
            sendValidationError(
               res,
               'Invalid request body',
               zodIssuesToDetails(parsed.error.issues)
            );
            return;
         }

         const result = await setKeySupplyCap(
            keyId,
            parsed.data.cap,
            req.user!.wallet
         );
         sendSuccess(res, result);
      } catch (error) {
         if (error instanceof AdminControlNotFoundError) {
            sendNotFound(res, error.entity);
            return;
         }
         if (error instanceof AdminControlConflictError) {
            sendConflict(res, error.message);
            return;
         }
         logger.error(
            { error, keyId: req.params.keyId },
            'Supply cap update failed'
         );
         next(error);
      }
   }
);

adminControlsRouter.post(
   '/keys/:keyId/pause/propose',
   adminGuard,
   async (req: AdminRequest, res, next) => {
      try {
         const result = await proposeKeyPause(
            String(req.params.keyId),
            req.adminId || 'unknown'
         );
         sendSuccess(res, result, 201);
      } catch (error) {
         if (error instanceof AdminControlNotFoundError) {
            sendNotFound(res, error.entity);
            return;
         }
         logger.error(
            { error, keyId: req.params.keyId },
            'Pause propose failed'
         );
         next(error);
      }
   }
);

adminControlsRouter.post(
   '/keys/:keyId/pause/approve',
   adminGuard,
   async (req: AdminRequest, res, next) => {
      try {
         const result = await approveKeyPause(
            String(req.params.keyId),
            req.adminId || 'unknown'
         );
         sendSuccess(res, result);
      } catch (error) {
         if (error instanceof AdminControlNotFoundError) {
            sendNotFound(res, error.entity);
            return;
         }
         if (error instanceof AdminControlForbiddenError) {
            sendForbidden(res, error.message);
            return;
         }
         logger.error(
            { error, keyId: req.params.keyId },
            'Pause approve failed'
         );
         next(error);
      }
   }
);

adminControlsRouter.post(
   '/keys/:keyId/circuit-breaker',
   adminGuard,
   async (req: AdminRequest, res, next) => {
      try {
         const keyId = String(req.params.keyId);
         const parsed = circuitBreakerSchema.safeParse(req.body);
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

         const result = await updateKeyCircuitBreaker(
            keyId,
            parsed.data.thresholdBps,
            req.adminId || 'unknown'
         );
         sendSuccess(res, result);
      } catch (error) {
         if (error instanceof AdminControlNotFoundError) {
            sendNotFound(res, error.entity);
            return;
         }
         logger.error(
            { error, keyId: req.params.keyId },
            'Circuit breaker update failed'
         );
         next(error);
      }
   }
);

export default adminControlsRouter;
