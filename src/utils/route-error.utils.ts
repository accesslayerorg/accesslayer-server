import { ErrorCode, ErrorCodeType } from '../constants/error.constants';

export interface RouteSafeErrorEnvelope {
   success: false;
   requestId?: string;
   error: {
      code: ErrorCodeType;
      message: string;
      details?: { message: string }[];
   };
}

export interface RouteSafeErrorResult {
   statusCode: number;
   body: RouteSafeErrorEnvelope;
}

export interface MapUnknownRouteErrorOptions {
   requestId?: string;
   includeDebug?: boolean;
}

/**
 * Maps an unknown error thrown from a route handler to a safe API error envelope.
 *
 * The helper is intended for the fallback path only — known errors (Zod, JWT,
 * Prisma, ApiError, payload-too-large, malformed JSON, etc.) should still be
 * mapped by their dedicated branches in the global error middleware so their
 * existing status codes and codes are preserved.
 *
 * In production-safe mode (`includeDebug=false`) the message is generic and no
 * stack or raw error is leaked. When `includeDebug` is true (development) the
 * original message and stack are surfaced for local debugging.
 *
 * The route context id (typically the `X-Request-ID`) is embedded so an
 * operator can correlate the response with server logs. Unknown failures
 * always map to 500; status-like properties on arbitrary errors are not trusted.
 */
export function mapUnknownRouteError(
   err: unknown,
   options: MapUnknownRouteErrorOptions = {}
): RouteSafeErrorResult {
   const { requestId, includeDebug = false } = options;

   const fromErr = err instanceof Error ? err : undefined;
   const details =
      includeDebug && fromErr?.stack
         ? [{ message: fromErr.stack }]
         : undefined;

   const body: RouteSafeErrorEnvelope = {
      success: false,
      error: {
         code: ErrorCode.INTERNAL_ERROR,
         message: includeDebug
            ? fromErr?.message || 'Internal server error'
            : 'Internal server error',
         ...(details ? { details } : {}),
      },
   };

   if (requestId) {
      body.requestId = requestId;
   }

   return { statusCode: 500, body };
}
