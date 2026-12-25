// src/modules/admin/admin-emails.routes.ts
// Admin visibility and replay endpoints for the persistent email queue (#1447, #1421).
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
   listEmailsQuerySchema,
   replayEmailParamsSchema,
} from '../email/email-queue.schemas';
import {
   EmailQueueNotFoundError,
   EmailQueueReplayStateError,
   listEmailMessages,
   replayFailedEmail,
} from '../email/email-queue.service';
import { createAuditEntry } from './audit-log.service';

const adminEmailsRouter = Router();

adminEmailsRouter.get(
   '/emails',
   adminGuard,
   async (req: AdminRequest, res, next) => {
      const parsed = listEmailsQuerySchema.safeParse(req.query);
      if (!parsed.success) {
         sendValidationError(
            res,
            'Invalid email queue query',
            zodIssuesToDetails(parsed.error.issues)
         );
         return;
      }

      try {
         sendSuccess(res, await listEmailMessages(parsed.data));
      } catch (error) {
         logger.error({ error }, 'Admin email queue list failed');
         next(error);
      }
   }
);

adminEmailsRouter.post(
   '/emails/:id/replay',
   adminGuard,
   async (req: AdminRequest, res, next) => {
      const parsed = replayEmailParamsSchema.safeParse(req.params);
      if (!parsed.success) {
         sendValidationError(
            res,
            'Invalid email id',
            zodIssuesToDetails(parsed.error.issues)
         );
         return;
      }

      try {
         const result = await replayFailedEmail(parsed.data.id);
         await createAuditEntry({
            actorWallet: req.adminId || 'unknown',
            actionType: 'EMAIL_REPLAYED',
            targetId: result.record.id,
            payload: {
               idempotencyKey: result.record.idempotencyKey,
               to: result.record.to,
               previousAttempts: result.previousAttempts,
               previousError: result.previousError,
            },
         });
         sendSuccess(res, result.record);
      } catch (error) {
         if (error instanceof EmailQueueNotFoundError) {
            sendNotFound(res, 'Email message');
            return;
         }
         if (error instanceof EmailQueueReplayStateError) {
            sendError(res, 409, ErrorCode.CONFLICT, error.message);
            return;
         }
         logger.error(
            { error, emailId: req.params.id },
            'Admin email replay failed'
         );
         next(error);
      }
   }
);

export default adminEmailsRouter;
