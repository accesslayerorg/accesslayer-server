import createClient, { type ClientOptions } from 'openapi-fetch';
import type { paths } from './generated/schema.js';

export type AccessLayerClient = ReturnType<typeof createClient<paths>>;

export interface CreateAccessLayerClientOptions extends ClientOptions {
   baseUrl: string;
   apiKey?: string;
   bearerToken?: string;
}

function normalizeBearerToken(token: string): string {
   return token.replace(/^bearer\s+/i, '').trim();
}

export function createAccessLayerClient(
   options: CreateAccessLayerClientOptions
): AccessLayerClient {
   const {
      apiKey,
      bearerToken,
      baseUrl,
      headers: restHeaders,
      ...rest
   } = options;

   const authHeaders: Record<string, string> = {};
   const trimmedApiKey = apiKey?.trim();
   if (trimmedApiKey) {
      authHeaders['x-api-key'] = trimmedApiKey;
   }

   if (bearerToken) {
      const normalizedToken = normalizeBearerToken(bearerToken);
      if (normalizedToken) {
         authHeaders.Authorization = `Bearer ${normalizedToken}`;
      }
   }

   const mergedHeaders: Record<string, string> = {
      ...authHeaders,
      ...(restHeaders &&
      typeof restHeaders === 'object' &&
      !Array.isArray(restHeaders)
         ? (restHeaders as Record<string, string>)
         : {}),
   };

   return createClient<paths>({
      ...rest,
      baseUrl: baseUrl.replace(/\/+$/, ''),
      headers: mergedHeaders,
   });
}

export interface PaginateCursorOptions {
   maxPages?: number;
}

export async function paginateCursor<T>(
   fetchPage: (
      cursor?: string
   ) => Promise<{ items: T[]; nextCursor?: string | null }>,
   options: PaginateCursorOptions = {}
): Promise<T[]> {
   const maxPages = options.maxPages ?? 500;
   const items: T[] = [];
   const seenCursors = new Set<string>();
   let cursor: string | undefined;
   let pages = 0;

   for (;;) {
      pages += 1;
      if (pages > maxPages) {
         throw new Error(`paginateCursor exceeded maxPages (${maxPages})`);
      }

      const page = await fetchPage(cursor);
      items.push(...page.items);

      const nextCursor = page.nextCursor?.trim() || null;
      if (!nextCursor) {
         return items;
      }

      if (seenCursors.has(nextCursor)) {
         throw new Error(
            `paginateCursor detected repeated cursor: ${nextCursor}`
         );
      }

      seenCursors.add(nextCursor);
      cursor = nextCursor;
   }
}

export type ApiError = {
   status: number;
   code?: string;
   message: string;
   details?: unknown;
   requestId?: string;
};

export function toApiError(status: number, error: unknown): ApiError {
   if (!error || typeof error !== 'object') {
      return {
         status,
         message:
            typeof error === 'string' && error.trim()
               ? error
               : 'Request failed',
      };
   }

   const record = error as Record<string, unknown>;
   const nested =
      record.error && typeof record.error === 'object'
         ? (record.error as Record<string, unknown>)
         : null;

   const code =
      typeof nested?.code === 'string'
         ? nested.code
         : typeof record.code === 'string'
           ? record.code
           : undefined;

   const message =
      typeof nested?.message === 'string'
         ? nested.message
         : typeof record.message === 'string'
           ? record.message
           : 'Request failed';

   const details =
      nested?.details !== undefined ? nested.details : record.details;
   const requestId =
      typeof record.requestId === 'string' ? record.requestId : undefined;

   return {
      status,
      code,
      message,
      details,
      requestId,
   };
}

export type { paths };
