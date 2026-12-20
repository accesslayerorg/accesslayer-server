// src/middlewares/wallet-ownership.middleware.ts
// Express middleware that gates a route on Stellar wallet ownership of the
// resource named by a path parameter. Backed by
// `utils/wallet-ownership.utils.ts` so the same check can be invoked from
// handlers when middleware composition is awkward.
//
// The caller's wallet address is read from the `x-wallet-address` header.
// Once an authenticated session layer lands this middleware should be wired
// to read from `req.user` instead — the helper takes a plain address either
// way.

import { Request, Response, NextFunction } from 'express';
import { Keypair } from '@stellar/stellar-base';
import { createHash } from 'crypto';
import { checkCreatorProfileOwnership } from '../utils/wallet-ownership.utils';
import { ErrorCode, sendError } from '../utils/api-response.utils';
import { StellarAddressSchema } from '../modules/wallet/wallet.schemas';
import { logger } from '../utils/logger.utils';

export interface WalletOwnedRequest extends Request {
   walletAddress?: string;
   ownerUserId?: string;
   signatureVerified?: boolean;
}

/**
 * Pull the Stellar wallet address from the `x-wallet-address` header.
 * Accepts the first value when the header was duplicated.
 */
function readWalletAddress(req: Request): string | undefined {
   const raw = req.headers['x-wallet-address'];
   if (Array.isArray(raw)) {
      return raw[0]?.trim() || undefined;
   }
   return typeof raw === 'string' ? raw.trim() || undefined : undefined;
}

/**
 * Produce middleware that enforces wallet ownership of the creator profile
 * named by `params[paramName]` (defaults to `creatorId`). On success the
 * caller's wallet address and the resolved owner user id are attached to the
 * request for downstream handlers.
 */
export function requireCreatorProfileOwnership(
   paramName: string = 'creatorId'
) {
   return async (
      req: WalletOwnedRequest,
      res: Response,
      next: NextFunction
   ): Promise<void> => {
      const address = readWalletAddress(req);
      if (!address) {
         sendError(
            res,
            401,
            ErrorCode.UNAUTHORIZED,
            'Wallet address is required to access this resource. Send it in the x-wallet-address header.'
         );
         return;
      }

      const addressValidation = StellarAddressSchema.safeParse(address);
      if (!addressValidation.success) {
         sendError(
            res,
            400,
            ErrorCode.BAD_REQUEST,
            'Invalid wallet address format. Stellar address must be 56 characters, start with G, and use Base32 characters.',
            addressValidation.error.issues.map(issue => ({
               field: 'x-wallet-address',
               message: issue.message,
            }))
         );
         return;
      }

      const rawParam =
         req.params[paramName] ??
         req.params.wallet ??
         req.params.creatorId ??
         req.params.id;
      const creatorIdOrHandle = Array.isArray(rawParam)
         ? rawParam[0]
         : rawParam;
      if (!creatorIdOrHandle) {
         sendError(
            res,
            400,
            ErrorCode.BAD_REQUEST,
            `Missing required path parameter "${paramName}".`
         );
         return;
      }

      const signature = req.headers['x-wallet-signature'];
      const timestamp = req.headers['x-timestamp'];

      if (signature || timestamp) {
         if (!signature || !timestamp) {
            sendError(
               res,
               401,
               ErrorCode.UNAUTHORIZED,
               'Missing required signature headers: x-wallet-signature, x-timestamp'
            );
            return;
         }

         const ts = parseInt(
            Array.isArray(timestamp) ? timestamp[0] : timestamp,
            10
         );
         if (isNaN(ts) || Math.abs(Date.now() - ts) > 5 * 60 * 1000) {
            sendError(
               res,
               400,
               ErrorCode.BAD_REQUEST,
               'Invalid or expired signature timestamp'
            );
            return;
         }

         try {
            const bodyJson = JSON.stringify(req.body);
            const payload = `${bodyJson}${timestamp}`;
            const message = createHash('sha256')
               .update(payload, 'utf8')
               .digest();
            const keypair = Keypair.fromPublicKey(address);
            const sigStr = Array.isArray(signature) ? signature[0] : signature;
            const valid = keypair.verify(
               message,
               Buffer.from(sigStr, 'base64')
            );
            if (!valid) {
               sendError(
                  res,
                  403,
                  ErrorCode.FORBIDDEN,
                  'Invalid wallet signature'
               );
               return;
            }
            req.signatureVerified = true;
         } catch {
            sendError(
               res,
               403,
               ErrorCode.FORBIDDEN,
               'Invalid wallet signature'
            );
            return;
         }
      }

      try {
         const verdict = await checkCreatorProfileOwnership(
            address,
            creatorIdOrHandle
         );

         if (verdict.status === 'wallet_not_found') {
            sendError(
               res,
               401,
               ErrorCode.UNAUTHORIZED,
               'Wallet address is not registered. Map your wallet to a user before accessing gated resources.'
            );
            return;
         }

         if (verdict.status === 'forbidden') {
            sendError(
               res,
               403,
               ErrorCode.FORBIDDEN,
               'Wallet does not own the requested resource.'
            );
            return;
         }

         req.walletAddress = address;
         req.ownerUserId = verdict.ownerUserId;
         next();
      } catch (error) {
         logger.error({ error }, 'Wallet ownership check failed');
         sendError(
            res,
            500,
            ErrorCode.INTERNAL_ERROR,
            'Failed to verify wallet ownership.'
         );
      }
   };
}
