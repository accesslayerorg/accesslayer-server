import { AsyncController } from '../../types/auth.types';
import { AuthenticatedRequest } from '../../middlewares/jwt-auth.middleware';
import { buildPaginationMeta } from '../../utils/pagination.utils';
import {
   sendConflict,
   sendForbidden,
   sendPaginatedSuccess,
   sendSuccess,
   sendValidationError,
   sendNotFound,
   zodIssuesToDetails,
} from '../../utils/api-response.utils';
import {
   GetWhitelistStatusQuery,
   GetWhitelistStatusQuerySchema,
   AddWhitelistBodySchema,
   RemoveWhitelistParamsSchema,
   CheckWhitelistBodySchema,
   ApplyWhitelistBodySchema,
   ListWhitelistApplicationsQuerySchema,
   ReviewWhitelistApplicationParamsSchema,
   RejectWhitelistApplicationBodySchema,
} from './whitelist.schemas';
import {
   getWhitelistStatus,
   creatorExists,
   resolveCreatorId,
   addWalletsToWhitelist,
   removeWalletFromWhitelist,
   listWhitelist,
   getBulkWhitelistStatus,
   submitWhitelistApplication,
   listPendingWhitelistApplications,
   approveWhitelistApplication,
   rejectWhitelistApplication,
} from './whitelist.service';

/**
 * GET /keys/:key_id/whitelist/:wallet
 * (also supports GET /keys/:keyId/whitelist?wallet=...)
 * Returns whitelist status and wallet approval status.
 * Public endpoint - no authentication required.
 */
export const httpGetWhitelistStatus: AsyncController = async (
   req,
   res,
   next
) => {
   try {
      const keyId = (req.params.key_id ?? req.params.keyId) as string;
      const wallet = req.params.wallet ?? req.query.wallet;

      if (!keyId) {
         return sendValidationError(res, 'Missing required parameters', [
            { field: 'keyId', message: 'Key ID is required' },
         ]);
      }

      if (!wallet) {
         return sendValidationError(res, 'Missing required parameters', [
            { field: 'wallet', message: 'Wallet address is required' },
         ]);
      }

      // Parse and validate query/path parameters
      const parsed = GetWhitelistStatusQuerySchema.safeParse({ wallet });
      if (!parsed.success) {
         return sendValidationError(res, 'Invalid query parameters', [
            { field: 'wallet', message: 'Invalid wallet address format' },
         ]);
      }

      const query = parsed.data as GetWhitelistStatusQuery;

      // Verify creator / key exists
      const exists = await creatorExists(keyId);
      if (!exists) {
         return sendNotFound(res, 'Creator');
      }

      const resolvedCreatorId = (await resolveCreatorId(keyId)) ?? keyId;

      // Get whitelist status with 30s caching
      const status = await getWhitelistStatus(resolvedCreatorId, query.wallet);

      return sendSuccess(res, {
         is_whitelisted: status.is_whitelisted,
         whitelist_mode_enabled: status.whitelist_mode_enabled,
         whitelistEnabled: status.whitelistEnabled,
         isApproved: status.isApproved,
      });
   } catch (error) {
      next(error);
   }
};

/**
 * POST /keys/:key_id/whitelist/check
 * Bulk check endpoint returning status for all submitted wallets.
 * Public endpoint - no authentication required.
 */
export const httpCheckWhitelistBulk: AsyncController = async (
   req,
   res,
   next
) => {
   try {
      const keyId = (req.params.key_id ?? req.params.keyId) as string;

      if (!keyId) {
         return sendValidationError(res, 'Missing required parameters', [
            { field: 'keyId', message: 'Key ID is required' },
         ]);
      }

      const parsed = CheckWhitelistBodySchema.safeParse(req.body);
      if (!parsed.success) {
         return sendValidationError(
            res,
            'Invalid request body',
            zodIssuesToDetails(parsed.error.issues)
         );
      }

      const exists = await creatorExists(keyId);
      if (!exists) {
         return sendNotFound(res, 'Key');
      }

      const resolvedCreatorId = (await resolveCreatorId(keyId)) ?? keyId;

      const bulkResult = await getBulkWhitelistStatus(
         resolvedCreatorId,
         parsed.data.wallets
      );

      return sendSuccess(res, bulkResult);
   } catch (error) {
      next(error);
   }
};

/**
 * POST /keys/:keyId/whitelist
 * Creator-only. Bulk-adds wallets to the key's whitelist.
 */
export const httpAddToWhitelist: AsyncController = async (req, res, next) => {
   try {
      const keyId = (req.params.key_id ?? req.params.keyId) as string;
      const parsed = AddWhitelistBodySchema.safeParse(req.body);
      if (!parsed.success) {
         return sendValidationError(
            res,
            'Invalid request body',
            zodIssuesToDetails(parsed.error.issues)
         );
      }

      const creatorId = await resolveCreatorId(keyId);
      if (!creatorId) {
         return sendNotFound(res, 'Key');
      }

      const result = await addWalletsToWhitelist(creatorId, parsed.data.wallets);
      return sendSuccess(res, result, result.added.length > 0 ? 201 : 200);
   } catch (error) {
      next(error);
   }
};

/**
 * DELETE /keys/:keyId/whitelist/:wallet
 * Creator-only. Removes a single wallet from the key's whitelist.
 */
export const httpRemoveFromWhitelist: AsyncController = async (
   req,
   res,
   next
) => {
   try {
      const keyId = (req.params.key_id ?? req.params.keyId) as string;
      const parsed = RemoveWhitelistParamsSchema.safeParse({
         keyId,
         wallet: req.params.wallet,
      });
      if (!parsed.success) {
         return sendValidationError(
            res,
            'Invalid path parameters',
            zodIssuesToDetails(parsed.error.issues)
         );
      }

      const creatorId = await resolveCreatorId(parsed.data.keyId);
      if (!creatorId) {
         return sendNotFound(res, 'Key');
      }

      const removed = await removeWalletFromWhitelist(
         creatorId,
         parsed.data.wallet
      );
      if (!removed) {
         return sendNotFound(res, 'Whitelist entry');
      }
      return sendSuccess(res, { removed: true, wallet: parsed.data.wallet });
   } catch (error) {
      next(error);
   }
};

/**
 * GET /keys/:keyId/whitelist
 * Creator-only. Returns the full whitelist synced from on-chain state.
 */
export const httpListWhitelist: AsyncController = async (req, res, next) => {
   try {
      const keyId = (req.params.key_id ?? req.params.keyId) as string;
      const creatorId = await resolveCreatorId(keyId);
      if (!creatorId) {
         return sendNotFound(res, 'Key');
      }

      const wallets = await listWhitelist(creatorId);
      return sendSuccess(res, { wallets, total: wallets.length });
   } catch (error) {
      next(error);
   }
};

/**
 * POST /keys/:keyId/whitelist/apply
 * Authenticated (JWT). Stores an application for the caller's wallet. The
 * optional body `wallet` must match the authenticated wallet. A repeat
 * application returns the existing application unchanged.
 */
export const httpApplyToWhitelist: AsyncController = async (
   req,
   res,
   next
) => {
   try {
      const keyId = (req.params.key_id ?? req.params.keyId) as string;
      const parsed = ApplyWhitelistBodySchema.safeParse(req.body ?? {});
      if (!parsed.success) {
         return sendValidationError(
            res,
            'Invalid request body',
            zodIssuesToDetails(parsed.error.issues)
         );
      }

      const authWallet = (req as AuthenticatedRequest).user!.wallet;
      const wallet = parsed.data.wallet ?? authWallet;
      if (wallet !== authWallet) {
         return sendForbidden(
            res,
            'Applications can only be submitted for your own wallet'
         );
      }

      const creatorId = await resolveCreatorId(keyId);
      if (!creatorId) {
         return sendNotFound(res, 'Key');
      }

      const result = await submitWhitelistApplication(
         creatorId,
         wallet,
         parsed.data.message
      );
      if (result.outcome === 'already_whitelisted') {
         return sendConflict(res, 'Wallet is already whitelisted');
      }
      return sendSuccess(
         res,
         { ...result.application, alreadyApplied: result.outcome === 'existing' },
         result.outcome === 'created' ? 201 : 200
      );
   } catch (error) {
      next(error);
   }
};

/**
 * GET /keys/:keyId/whitelist/applications
 * Creator-only. Paginated pending applications, oldest first.
 */
export const httpListWhitelistApplications: AsyncController = async (
   req,
   res,
   next
) => {
   try {
      const keyId = (req.params.key_id ?? req.params.keyId) as string;
      const parsed = ListWhitelistApplicationsQuerySchema.safeParse(req.query);
      if (!parsed.success) {
         return sendValidationError(
            res,
            'Invalid query parameters',
            zodIssuesToDetails(parsed.error.issues)
         );
      }

      const creatorId = await resolveCreatorId(keyId);
      if (!creatorId) {
         return sendNotFound(res, 'Key');
      }

      const { page, pageSize } = parsed.data;
      const { items, total } = await listPendingWhitelistApplications(
         creatorId,
         page,
         pageSize
      );
      const meta = buildPaginationMeta({ page, pageSize, totalItems: total });
      return sendPaginatedSuccess(res, items, {
         page: meta.page,
         limit: meta.pageSize,
         totalCount: meta.totalItems,
         totalPages: meta.totalPages,
         hasNextPage: meta.hasNextPage,
         hasPrevPage: meta.hasPreviousPage,
      });
   } catch (error) {
      next(error);
   }
};

/**
 * POST /keys/:keyId/whitelist/applications/:wallet/approve
 * Creator-only. Adds the wallet to the whitelist and marks it approved.
 */
export const httpApproveWhitelistApplication: AsyncController = async (
   req,
   res,
   next
) => {
   try {
      const keyId = (req.params.key_id ?? req.params.keyId) as string;
      const parsed = ReviewWhitelistApplicationParamsSchema.safeParse({
         keyId,
         wallet: req.params.wallet,
      });
      if (!parsed.success) {
         return sendValidationError(
            res,
            'Invalid path parameters',
            zodIssuesToDetails(parsed.error.issues)
         );
      }

      const creatorId = await resolveCreatorId(parsed.data.keyId);
      if (!creatorId) {
         return sendNotFound(res, 'Key');
      }

      const result = await approveWhitelistApplication(
         creatorId,
         parsed.data.wallet,
         (req as AuthenticatedRequest).user!.wallet
      );
      if (result.outcome === 'not_found') {
         return sendNotFound(res, 'Whitelist application');
      }
      if (result.outcome === 'conflict') {
         return sendConflict(
            res,
            `Application is already ${result.application.status}`
         );
      }
      return sendSuccess(res, result.application);
   } catch (error) {
      next(error);
   }
};

/**
 * POST /keys/:keyId/whitelist/applications/:wallet/reject
 * Creator-only. Marks the application rejected with an optional reason.
 */
export const httpRejectWhitelistApplication: AsyncController = async (
   req,
   res,
   next
) => {
   try {
      const keyId = (req.params.key_id ?? req.params.keyId) as string;
      const params = ReviewWhitelistApplicationParamsSchema.safeParse({
         keyId,
         wallet: req.params.wallet,
      });
      if (!params.success) {
         return sendValidationError(
            res,
            'Invalid path parameters',
            zodIssuesToDetails(params.error.issues)
         );
      }
      const body = RejectWhitelistApplicationBodySchema.safeParse(
         req.body ?? {}
      );
      if (!body.success) {
         return sendValidationError(
            res,
            'Invalid request body',
            zodIssuesToDetails(body.error.issues)
         );
      }

      const creatorId = await resolveCreatorId(params.data.keyId);
      if (!creatorId) {
         return sendNotFound(res, 'Key');
      }

      const result = await rejectWhitelistApplication(
         creatorId,
         params.data.wallet,
         (req as AuthenticatedRequest).user!.wallet,
         body.data.reason
      );
      if (result.outcome === 'not_found') {
         return sendNotFound(res, 'Whitelist application');
      }
      if (result.outcome === 'conflict') {
         return sendConflict(
            res,
            `Application is already ${result.application.status}`
         );
      }
      return sendSuccess(res, result.application);
   } catch (error) {
      next(error);
   }
};
