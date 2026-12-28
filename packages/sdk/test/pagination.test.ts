import { afterEach, describe, expect, it, vi } from 'vitest';
import { createAccessLayerClient, paginateCursor } from '../src/index.js';

type FetchInput = Parameters<typeof fetch>[0];
type FetchInit = Parameters<typeof fetch>[1];

afterEach(() => {
   vi.unstubAllGlobals();
});

describe('paginateCursor', () => {
   it('collects items across pages and forwards each cursor', async () => {
      const pages: Record<
         string,
         { items: string[]; nextCursor?: string | null }
      > = {
         first: { items: ['a', 'b'], nextCursor: 'cursor-2' },
         'cursor-2': { items: ['c'], nextCursor: 'cursor-3' },
         'cursor-3': { items: ['d'], nextCursor: null },
      };
      const fetchPage = vi.fn(async (cursor?: string) => {
         const key = cursor ?? 'first';
         const page = pages[key];
         if (!page) throw new Error(`Unexpected cursor: ${key}`);
         return page;
      });

      const items = await paginateCursor(fetchPage);

      expect(items).toEqual(['a', 'b', 'c', 'd']);
      expect(fetchPage.mock.calls).toEqual([
         [undefined],
         ['cursor-2'],
         ['cursor-3'],
      ]);
   });

   it('stops when nextCursor is blank or missing', async () => {
      const fetchPage = vi.fn(async () => ({
         items: ['a'],
         nextCursor: '   ',
      }));

      expect(await paginateCursor(fetchPage)).toEqual(['a']);
      expect(fetchPage).toHaveBeenCalledTimes(1);

      const noCursor = vi.fn(async () => ({ items: ['b'] }));
      expect(await paginateCursor(noCursor)).toEqual(['b']);
      expect(noCursor).toHaveBeenCalledTimes(1);
   });

   it('returns an empty array for an empty first page', async () => {
      expect(
         await paginateCursor(async () => ({ items: [], nextCursor: null }))
      ).toEqual([]);
   });

   it('rejects repeated cursors', async () => {
      await expect(
         paginateCursor(async () => ({ items: ['a'], nextCursor: 'loop' }))
      ).rejects.toThrow('paginateCursor detected repeated cursor: loop');
   });

   it('enforces maxPages', async () => {
      let page = 0;
      const fetchPage = vi.fn(async () => {
         page += 1;
         return { items: [page], nextCursor: `cursor-${page}` };
      });

      await expect(
         paginateCursor(fetchPage, { maxPages: 2 })
      ).rejects.toThrow('paginateCursor exceeded maxPages (2)');
      expect(fetchPage).toHaveBeenCalledTimes(2);
   });

   it('paginates a cursor-paginated API response using the generated client', async () => {
      const pages: Record<
         string,
         {
            items: string[];
            nextCursor: string | null;
            hasMore: boolean;
            limit: number;
         }
      > = {
         first: {
            items: ['key-1', 'key-2'],
            nextCursor: 'cursor-2',
            hasMore: true,
            limit: 2,
         },
         'cursor-2': {
            items: ['key-3'],
            nextCursor: null,
            hasMore: false,
            limit: 2,
         },
      };
      const fetchMock = vi.fn(
         async (input: FetchInput, init?: FetchInit) => {
            const request =
               input instanceof Request ? input : new Request(input, init);
            const cursor =
               new URL(request.url).searchParams.get('cursor') || 'first';
            const page = pages[cursor];
            if (!page) throw new Error(`Unexpected cursor: ${cursor}`);
            return new Response(JSON.stringify({ success: true, data: page }), {
               status: 200,
               headers: { 'content-type': 'application/json' },
            });
         }
      );
      vi.stubGlobal('fetch', fetchMock);

      const client = createAccessLayerClient({
         baseUrl: 'http://localhost:3000',
      });
      const items = await paginateCursor(async cursor => {
         const result = await client.GET('/search/keys', {
            query: { q: 'stellar', ...(cursor ? { cursor } : {}) },
         });
         if (!result.data) {
            throw new Error('Expected search results');
         }
         return result.data.data;
      });

      expect(items).toEqual(['key-1', 'key-2', 'key-3']);
      expect(fetchMock).toHaveBeenCalledTimes(2);
      const secondInput = fetchMock.mock.calls[1][0];
      const secondUrl =
         secondInput instanceof Request
            ? secondInput.url
            : String(secondInput);
      expect(new URL(secondUrl).searchParams.get('cursor')).toBe('cursor-2');
   });
});
