import { afterEach, describe, expect, it, vi } from 'vitest';
import { createAccessLayerClient, toApiError } from '../src/index.js';

afterEach(() => {
   vi.unstubAllGlobals();
});

describe('toApiError', () => {
   it('extracts nested error fields and requestId', () => {
      expect(
         toApiError(400, {
            success: false,
            requestId: 'req_123',
            error: {
               code: 'VALIDATION_ERROR',
               message: 'Validation failed',
               details: [
                  { field: 'limit', message: 'Invalid limit' },
                  { field: 'q', message: 'Required' },
               ],
            },
         })
      ).toEqual({
         status: 400,
         code: 'VALIDATION_ERROR',
         message: 'Validation failed',
         details: [
            { field: 'limit', message: 'Invalid limit' },
            { field: 'q', message: 'Required' },
         ],
         requestId: 'req_123',
      });
   });

   it('falls back to top-level code and message', () => {
      expect(
         toApiError(401, {
            code: 'UNAUTHORIZED',
            message: 'Invalid or expired token',
         })
      ).toEqual({
         status: 401,
         code: 'UNAUTHORIZED',
         message: 'Invalid or expired token',
         details: undefined,
         requestId: undefined,
      });
   });

   it('handles strings, empty values, and objects without error codes', () => {
      expect(toApiError(500, 'Internal Server Error')).toEqual({
         status: 500,
         code: undefined,
         message: 'Internal Server Error',
         details: undefined,
         requestId: undefined,
      });
      expect(toApiError(502, null).message).toBe('Request failed');
      expect(toApiError(503, '   ').message).toBe('Request failed');
      expect(toApiError(504, { requestId: 'req_504' })).toMatchObject({
         status: 504,
         message: 'Request failed',
         requestId: 'req_504',
      });
   });
});

describe('client error responses', () => {
   it('exposes a 400 error body and normalizes it with toApiError', async () => {
      const body = {
         success: false,
         requestId: 'req_400',
         error: {
            code: 'VALIDATION_ERROR',
            message: 'Validation failed',
            details: [{ field: 'limit', message: 'Invalid limit' }],
         },
      };
      vi.stubGlobal(
         'fetch',
         vi.fn(async () =>
            new Response(JSON.stringify(body), {
               status: 400,
               headers: { 'content-type': 'application/json' },
            })
         )
      );

      const client = createAccessLayerClient({
         baseUrl: 'http://localhost:3000/',
      });
      const result = await client.GET('/creators', { query: { limit: '9999' } });

      expect(result.response.status).toBe(400);
      expect(result.data).toBeUndefined();
      expect(result.error).toMatchObject(body);
      expect(toApiError(result.response.status, result.error)).toEqual({
         status: 400,
         code: 'VALIDATION_ERROR',
         message: 'Validation failed',
         details: [{ field: 'limit', message: 'Invalid limit' }],
         requestId: 'req_400',
      });
   });

   it('returns 401 errors without throwing', async () => {
      const body = {
         success: false,
         requestId: 'req_401',
         error: {
            code: 'UNAUTHORIZED',
            message: 'Invalid or expired token',
         },
      };
      vi.stubGlobal(
         'fetch',
         vi.fn(async () =>
            new Response(JSON.stringify(body), {
               status: 401,
               headers: { 'content-type': 'application/json' },
            })
         )
      );

      const client = createAccessLayerClient({
         baseUrl: 'http://localhost:3000',
         apiKey: 'bad-key',
      });
      const result = await client.GET('/creators');

      expect(result.response.status).toBe(401);
      expect(result.data).toBeUndefined();
      expect(toApiError(result.response.status, result.error)).toEqual({
         status: 401,
         code: 'UNAUTHORIZED',
         message: 'Invalid or expired token',
         details: undefined,
         requestId: 'req_401',
      });
   });
});
