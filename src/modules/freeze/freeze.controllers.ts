import { NextFunction, Response } from 'express';
import { AsyncController } from '../../types/auth.types';
import { AdminRequest } from '../../middlewares/admin-guard.middleware';
import {
   sendSuccess,
   sendValidationError,
   sendNotFound,
} from '../../utils/api-response.utils';
import { attachTimestampHeader } from '../../utils/timestamp-headers.utils';
import {
   KeyIdParamSchema,
   FreezeBodySchema,
   UnfreezeBodySchema,
} from './freeze.schemas';
import {
   getFreezeStatus,
   getFreezeHistory,
   emergencyFreeze,
   initiateUnfreeze,
} from './freeze.service';
import { prisma } from '../../utils/prisma.utils';

export const httpGetFreezeStatus: AsyncController = async (req, res, next) => {
   try {
      const parsed = KeyIdParamSchema.safeParse(req.params);
      if (!parsed.success)
         return sendValidationError(
            res,
            'Invalid keyId',
            parsed.error.issues.map(i => ({
               field: i.path.join('.'),
               message: i.message,
            }))
         );
      const exists = await prisma.keyOwnership.findFirst({
         where: { creatorId: parsed.data.keyId },
      });
      if (!exists) return sendNotFound(res, 'Key');
      const status = await getFreezeStatus(parsed.data.keyId);
      attachTimestampHeader(res);
      sendSuccess(res, {
         ...status,
         is_frozen: status.isFrozen,
         expiry_timestamp: status.expiryTimestamp,
         frozen_at: status.frozenAt,
      });
   } catch (e) {
      next(e);
   }
};

export const httpGetFreezeHistory: AsyncController = async (req, res, next) => {
   try {
      const parsed = KeyIdParamSchema.safeParse(req.params);
      if (!parsed.success)
         return sendValidationError(
            res,
            'Invalid keyId',
            parsed.error.issues.map(i => ({
               field: i.path.join('.'),
               message: i.message,
            }))
         );
      const exists = await prisma.keyOwnership.findFirst({
         where: { creatorId: parsed.data.keyId },
      });
      if (!exists) return sendNotFound(res, 'Key');
      const history = await getFreezeHistory(parsed.data.keyId);
      attachTimestampHeader(res);
      sendSuccess(res, history);
   } catch (e) {
      next(e);
   }
};

export const httpEmergencyFreeze = async (
   req: AdminRequest,
   res: Response,
   next: NextFunction
) => {
   try {
      const params = KeyIdParamSchema.safeParse(req.params);
      if (!params.success)
         return sendValidationError(
            res,
            'Invalid keyId',
            params.error.issues.map(i => ({
               field: i.path.join('.'),
               message: i.message,
            }))
         );
      const body = FreezeBodySchema.safeParse(req.body);
      if (!body.success)
         return sendValidationError(
            res,
            'Invalid body',
            body.error.issues.map(i => ({
               field: i.path.join('.'),
               message: i.message,
            }))
         );
      const adminId = req.adminId;
      if (!adminId) return sendValidationError(res, 'Admin id missing');
      const status = await emergencyFreeze(
         params.data.keyId,
         body.data.reason,
         adminId
      );
      sendSuccess(res, status, 201, 'Key frozen');
   } catch (e) {
      next(e);
   }
};

export const httpInitiateUnfreeze = async (
   req: AdminRequest,
   res: Response,
   next: NextFunction
) => {
   try {
      const params = KeyIdParamSchema.safeParse(req.params);
      if (!params.success)
         return sendValidationError(
            res,
            'Invalid keyId',
            params.error.issues.map(i => ({
               field: i.path.join('.'),
               message: i.message,
            }))
         );
      const body = UnfreezeBodySchema.safeParse(req.body ?? {});
      if (!body.success)
         return sendValidationError(
            res,
            'Invalid body',
            body.error.issues.map(i => ({
               field: i.path.join('.'),
               message: i.message,
            }))
         );
      const adminId = req.adminId;
      if (!adminId) return sendValidationError(res, 'Admin id missing');
      const status = await initiateUnfreeze(
         params.data.keyId,
         adminId,
         body.data.reason
      );
      sendSuccess(res, status, 202, 'Unfreeze proposal created');
   } catch (e) {
      next(e);
   }
};
