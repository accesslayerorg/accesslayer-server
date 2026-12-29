// src/middlewares/admin-or-internal-auth.middleware.ts
import { Request, Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';
import { envConfig } from '../config';
import { sendUnauthorized } from '../utils/api-response.utils';
import { extractBearerToken } from '../utils/jwt.utils';
import { logExpiredTokenRejection } from '../utils/expired-token-log.utils';

function hasValidInternalApiKey(req: Request): boolean {
   const configuredKey =
      envConfig.INTERNAL_SERVICE_KEY ||
      process.env.INDEXER_API_KEY ||
      process.env.INTERNAL_API_KEY;
   if (!configuredKey) return false;

   const providedHeader =
      req.headers['x-api-key'] || req.headers['x-internal-service-key'];
   const providedKey =
      (Array.isArray(providedHeader) ? providedHeader[0] : providedHeader) ||
      extractBearerToken(req.headers.authorization);

   if (!providedKey) return false;
   return providedKey === configuredKey;
}

function hasValidAdminToken(req: Request): boolean {
   const authHeader = req.headers.authorization;
   if (!authHeader?.startsWith('Bearer ')) return false;

   const token = authHeader.slice(7);
   try {
      const payload = jwt.verify(token, envConfig.JWT_SECRET) as {
         sub?: string;
         adminId?: string;
         role?: string;
      };
      const adminId = payload.adminId ?? payload.sub;
      return payload.role === 'admin' && !!adminId;
   } catch (error) {
      if (error instanceof jwt.TokenExpiredError) {
         logExpiredTokenRejection(req, token, error);
      }
      return false;
   }
}

export function requireAdminOrInternalApiKey(
   req: Request,
   res: Response,
   next: NextFunction
): void {
   if (hasValidInternalApiKey(req)) {
      next();
      return;
   }

   if (hasValidAdminToken(req)) {
      next();
      return;
   }

   sendUnauthorized(
      res,
      'Authentication required. Provide an internal service key or admin credentials.'
   );
}
