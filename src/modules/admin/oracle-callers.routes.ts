// src/modules/admin/oracle-callers.routes.ts
import { Router } from 'express';
import {
   adminGuard,
   type AdminRequest,
} from '../../middlewares/admin-guard.middleware';
import {
   sendConflict,
   sendError,
   sendNotFound,
   sendSuccess,
} from '../../utils/api-response.utils';
import { ErrorCode } from '../../constants/error.constants';
import { logger } from '../../utils/logger.utils';
import { addOracleCallerSchema } from './oracle-callers.schemas';
import {
   addOracleCaller,
   listOracleCallers,
   OracleCallerAlreadyExistsError,
   OracleCallerNotFoundError,
   revokeOracleCaller,
} from './oracle-callers.service';

const oracleCallersRouter = Router();

oracleCallersRouter.get(
   '/oracle/callers',
   adminGuard,
   async (_req: AdminRequest, res, next) => {
      try {
         sendSuccess(res, await listOracleCallers());
      } catch (error) {
         logger.error({ error }, 'Oracle callers list failed');
         next(error);
      }
   }
);

oracleCallersRouter.post(
   '/oracle/callers',
   adminGuard,
   async (req: AdminRequest, res, next) => {
      const parsed = addOracleCallerSchema.safeParse(req.body);
      if (!parsed.success) {
         sendError(
            res,
            422,
            ErrorCode.UNPROCESSABLE_ENTITY,
            'Invalid contract address'
         );
         return;
      }

      try {
         const caller = await addOracleCaller(parsed.data.address, req.adminId);
         sendSuccess(res, caller, 202);
      } catch (error) {
         if (error instanceof OracleCallerAlreadyExistsError) {
            sendConflict(res, error.message);
            return;
         }
         logger.error({ error }, 'Oracle caller add failed');
         next(error);
      }
   }
);

oracleCallersRouter.delete(
   '/oracle/callers/:address',
   adminGuard,
   async (req: AdminRequest, res, next) => {
      try {
         const result = await revokeOracleCaller(
            String(req.params.address),
            req.adminId
         );
         sendSuccess(res, result, 202);
      } catch (error) {
         if (error instanceof OracleCallerNotFoundError) {
            sendNotFound(res, 'Oracle caller');
            return;
         }
         logger.error(
            { error, address: req.params.address },
            'Oracle caller remove failed'
         );
         next(error);
      }
   }
);

export default oracleCallersRouter;
