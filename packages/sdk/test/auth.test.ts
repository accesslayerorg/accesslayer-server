import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createAccessLayerClient } from '../src/index.js';

type FetchInput = Parameters<typeof fetch>[0];
type FetchInit = Parameters<typeof fetch>[1];

const requests: Request[] = [];
const okBody = JSON.stringify({
   success: true,
   data: {
      items: [],
      meta: { limit: 20, offset: 0, total: 0, hasMore: false },
   },
});

beforeEach(() => {
   requests.length = 0;
   vi.stubGlobal(
      'fetch',
      vi.fn(async (input: FetchInput, init?: FetchInit) => {
         const request =
            input instanceof Request ? input : new Request(input, init);
         requests.push(request);
         return new Response(okBody, {
            status: 200,
            headers: { 'content-type': 'application/json' },
         });
      })
   );
});

afterEach(() => {
   vi.unstubAllGlobals();
});

describe('createAccessLayerClient authentication headers', () => {
   it('sets a trimmed x-api-key header and strips trailing baseUrl slashes', async () => {
      const client = createAccessLayerClient({
         baseUrl: 'http://localhost:3000///',
         apiKey: '  secret-key  ',
      });

      const result = await client.GET('/creators');

      expect(result.response.status).toBe(200);
      expect(requests).toHaveLength(1);
      expect(new URL(requests[0].url).origin).toBe('http://localhost:3000');
      expect(new URL(requests[0].url).pathname).toBe('/creators');
      expect(requests[0].headers.get('x-api-key')).toBe('secret-key');
      expect(requests[0].headers.get('authorization')).toBeNull();
   });

   it('normalizes a bearer token to a single Bearer authorization header', async () => {
      const client = createAccessLayerClient({
         baseUrl: 'http://localhost:3000',
         bearerToken: 'bearer access-token',
      });

      await client.GET('/creators');

      expect(requests[0].headers.get('authorization')).toBe(
         'Bearer access-token'
      );
      expect(requests[0].headers.get('x-api-key')).toBeNull();
   });

   it('sends both auth headers and lets explicit headers override them', async () => {
      const client = createAccessLayerClient({
         baseUrl: 'http://localhost:3000',
         apiKey: 'default-key',
         bearerToken: 'BEARER default-token',
         headers: {
            'x-api-key': 'override-key',
            'x-client': 'test-suite',
         },
      });

      await client.GET('/creators');

      expect(requests[0].headers.get('x-api-key')).toBe('override-key');
      expect(requests[0].headers.get('authorization')).toBe(
         'Bearer default-token'
      );
      expect(requests[0].headers.get('x-client')).toBe('test-suite');
   });

   it('omits auth headers for blank credentials', async () => {
      const client = createAccessLayerClient({
         baseUrl: 'http://localhost:3000',
         apiKey: '   ',
         bearerToken: 'Bearer   ',
      });

      await client.GET('/creators');

      expect(requests[0].headers.get('x-api-key')).toBeNull();
      expect(requests[0].headers.get('authorization')).toBeNull();
   });
});
