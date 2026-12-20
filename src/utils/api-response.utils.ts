// src/utils/api-response.utils.ts
// Shared API response formatters for consistent client-facing responses.

import { Response } from 'express';
import { ZodIssue } from 'zod';
import { ErrorCode, ErrorCodeType } from '../constants/error.constants';
import { requestContextStorage } from './als.utils';
import { serializeBigInt } from './bigint-serializer.utils';

export interface ApiErrorDetail {
   field?: string;
   message: string;
}

/**
 * Standard API error response shape.
 */
export interface ApiErrorResponse {
   success: false;
   requestId?: string;
   error: {
      code: string;
      message: string;
      details?: ApiErrorDetail[];
   };
}

/**
 * Thrown by {@link buildErrorResponse} when called with an empty or
 * whitespace-only error code.
 */
export class InvalidErrorCode extends Error {
   constructor() {
      super('buildErrorResponse: error code must not be an empty string');
      this.name = 'InvalidErrorCode';
   }
}

function normalizeDetails(
   details?: ApiErrorDetail[]
): ApiErrorDetail[] | undefined {
   if (!details || details.length === 0) {
      return undefined;
   }

   return details.map(detail => ({
      ...(detail.field ? { field: detail.field } : {}),
      message: detail.message,
   }));
}

function setJsonHeaders(res: Response): void {
   if (res.headersSent) {
      return;
   }
   if (typeof res.setHeader === 'function') {
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
   }
}

/**
 * Builds a structured error response body, embedding the request ID from the
 * current async-local-storage context when available.
 */
export function buildErrorResponse(
   code: ErrorCodeType,
   message: string,
   details?: ApiErrorDetail[]
): ApiErrorResponse {
   const normalizedCode = typeof code === 'string' ? code.trim() : '';
   if (!normalizedCode) {
      throw new InvalidErrorCode();
   }

   const requestId = requestContextStorage.getStore()?.requestId;
   const normalizedDetails = normalizeDetails(details);

   return {
      success: false,
      ...(requestId ? { requestId } : {}),
      error: {
         code: normalizedCode,
         message,
         ...(normalizedDetails ? { details: normalizedDetails } : {}),
      },
   };
}

/**
 * Standard API success response shape.
 */
export interface ApiSuccessResponse<T = unknown> {
   success: true;
   data: T;
   message?: string;
}

/**
 * Standard API pagination metadata.
 */
export interface PaginationMetadata {
   page: number;
   limit: number;
   totalCount: number;
   totalPages: number;
   hasNextPage: boolean;
   hasPrevPage: boolean;
}

/**
 * Standard paginated API response shape.
 */
export interface PaginatedResponse<T = unknown> {
   success: true;
   data: T[];
   meta: PaginationMetadata;
   message?: string;
}

export { ErrorCode, ErrorCodeType };

// ── Formatters ───────────────────────────────────────────────

/**
 * Send a formatted error response.
 */
export function sendError(
   res: Response,
   statusCode: number,
   code: ErrorCodeType,
   message: string,
   details?: ApiErrorDetail[]
): void {
   const body = buildErrorResponse(code, message, details);
   if (res.headersSent) {
      return;
   }
   setJsonHeaders(res);
   res.status(statusCode).json(body);
}

/**
 * Send a formatted success response.
 */
export function sendSuccess<T>(
   res: Response,
   data: T,
   statusCode = 200,
   message?: string
): void {
   const body: ApiSuccessResponse<T> = {
      success: true,
      data: serializeBigInt(data) as T,
      ...(message ? { message } : {}),
   };
   if (res.headersSent) {
      return;
   }
   setJsonHeaders(res);
   res.status(statusCode).json(body);
}

/**
 * Send a formatted paginated success response.
 */
export function sendPaginatedSuccess<T>(
   res: Response,
   data: T[],
   meta: PaginationMetadata,
   statusCode = 200,
   message?: string
): void {
   const body: PaginatedResponse<T> = {
      success: true,
      data: serializeBigInt(data) as T[],
      meta: serializeBigInt(meta) as PaginationMetadata,
      ...(message ? { message } : {}),
   };
   if (res.headersSent) {
      return;
   }
   setJsonHeaders(res);
   res.status(statusCode).json(body);
}

// ── Convenience helpers ──────────────────────────────────────

/**
 * Maps Zod issues to the standard `details` array used in error responses.
 */
export function zodIssuesToDetails(issues: ZodIssue[]): ApiErrorDetail[] {
   return issues.map(issue => ({
      field: issue.path.length > 0 ? issue.path.join('.') : undefined,
      message: issue.message,
   }));
}

export function sendValidationError(
   res: Response,
   message: string,
   details?: ApiErrorDetail[]
): void {
   sendError(res, 400, ErrorCode.VALIDATION_ERROR, message, details);
}

export function sendNotFound(res: Response, resource: string): void {
   const normalizedResource = resource.trim() || 'Resource';
   sendError(res, 404, ErrorCode.NOT_FOUND, `${normalizedResource} not found`);
}

export function sendCreatorParamNotFound(res: Response): void {
   sendNotFound(res, 'Creator');
}

export function sendUnauthorized(
   res: Response,
   message = 'Unauthorized access',
   details?: ApiErrorDetail[]
): void {
   sendError(res, 401, ErrorCode.UNAUTHORIZED, message, details);
}

export function sendForbidden(
   res: Response,
   message = 'Access forbidden',
   details?: ApiErrorDetail[]
): void {
   sendError(res, 403, ErrorCode.FORBIDDEN, message, details);
}

export function sendConflict(res: Response, message: string): void {
   sendError(res, 409, ErrorCode.CONFLICT, message);
}
