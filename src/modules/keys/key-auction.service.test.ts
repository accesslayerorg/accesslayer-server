// src/modules/keys/key-auction.service.test.ts
const redisStore = new Map<string, string>();

jest.mock('../../utils/redis.utils', () => ({
   cacheGetJson: jest.fn(async (key: string) => {
      const raw = redisStore.get(key);
      if (!raw) return null;
      try {
         return JSON.parse(raw);
      } catch {
         return null;
      }
   }),
   cacheSetJson: jest.fn(async (key: string, value: unknown, _ttl: number) => {
      redisStore.set(key, JSON.stringify(value));
   }),
   cacheInvalidate: jest.fn(async (...keys: string[]) => {
      for (const key of keys) redisStore.delete(key);
   }),
}));

jest.mock('../../utils/prisma.utils', () => ({
   prisma: {
      creatorProfile: {
         findUnique: jest.fn(),
      },
      registeredKey: {
         findFirst: jest.fn(),
      },
   },
}));

import { nativeToScVal, xdr } from '@stellar/stellar-base';
import { prisma } from '../../utils/prisma.utils';
import {
   getKeyAuction,
   KeyNotFoundError,
   invalidateKeyAuctionCache,
} from './key-auction.service';
import { REDIS_KEYS } from '../../constants/notifications.constants';
import {
   creatorKeysFixture as fixture,
   fixtureFetch,
} from './__fixtures__/creator-keys-rpc';

describe('key-auction.service', () => {
   beforeEach(() => {
      redisStore.clear();
      jest.clearAllMocks();
   });

   it('returns not_configured auction state for an existing key with no on-chain auction', async () => {
      (prisma.creatorProfile.findUnique as jest.Mock).mockResolvedValue({
         id: 'key-1',
      });

      const auction = await getKeyAuction('key-1');
      expect(auction).toEqual({
         auctionPrice: '0',
         auctionSupply: 0,
         auctionSold: 0,
         auctionStatus: 'not_configured',
      });
   });

   it('caches the result in Redis', async () => {
      (prisma.creatorProfile.findUnique as jest.Mock).mockResolvedValue({
         id: 'key-1',
      });

      await getKeyAuction('key-1');
      expect(redisStore.has(REDIS_KEYS.keyAuction('key-1'))).toBe(true);
   });

   it('serves from cache on subsequent calls', async () => {
      (prisma.creatorProfile.findUnique as jest.Mock).mockResolvedValue({
         id: 'key-1',
      });

      await getKeyAuction('key-1');
      (prisma.creatorProfile.findUnique as jest.Mock).mockClear();

      const cached = await getKeyAuction('key-1');
      expect(cached.auctionStatus).toBe('not_configured');
      expect(prisma.creatorProfile.findUnique).not.toHaveBeenCalled();
   });

   it('throws KeyNotFoundError for unknown key IDs', async () => {
      (prisma.creatorProfile.findUnique as jest.Mock).mockResolvedValue(null);
      await expect(getKeyAuction('missing')).rejects.toBeInstanceOf(
         KeyNotFoundError
      );
   });

   it('invalidation removes the cached entry', async () => {
      (prisma.creatorProfile.findUnique as jest.Mock).mockResolvedValue({
         id: 'key-1',
      });
      await getKeyAuction('key-1');
      expect(redisStore.has(REDIS_KEYS.keyAuction('key-1'))).toBe(true);

      await invalidateKeyAuctionCache('key-1');
      expect(redisStore.has(REDIS_KEYS.keyAuction('key-1'))).toBe(false);
   });

   describe('on-chain reads (recorded creator-keys ledger entries)', () => {
      let fetchSpy: jest.SpyInstance;

      /** Serves the fixture with the recorded AuctionConfig swapped for `val`. */
      function fetchWithAuction(val: xdr.ScVal | null): typeof fetch {
         return (async (input: unknown, init?: { body?: unknown }) => {
            const response = await fixtureFetch(input, init);
            const json = await response.json();
            const recorded = json.result.entries[0];
            const entries =
               val === null
                  ? []
                  : [
                       {
                          ...recorded,
                          xdr: auctionEntryXdr(recorded.xdr, val),
                       },
                    ];
            return new Response(
               JSON.stringify({ ...json, result: { ...json.result, entries } }),
               { status: 200 }
            );
         }) as typeof fetch;
      }

      function auctionEntryXdr(recordedXdr: string, val: xdr.ScVal): string {
         const data = xdr.LedgerEntryData.fromXDR(recordedXdr, 'base64');
         data.contractData().val(val);
         return data.toXDR('base64');
      }

      function auctionConfig(
         price: number,
         supply: number,
         sold: number
      ): xdr.ScVal {
         const field = (key: string, val: xdr.ScVal) =>
            new xdr.ScMapEntry({ key: xdr.ScVal.scvSymbol(key), val });
         return xdr.ScVal.scvMap([
            field('auction_price', nativeToScVal(price, { type: 'i128' })),
            field('auction_sold', xdr.ScVal.scvU32(sold)),
            field('auction_supply', xdr.ScVal.scvU32(supply)),
         ]);
      }

      beforeEach(() => {
         (prisma.creatorProfile.findUnique as jest.Mock).mockResolvedValue({
            id: 'key-1',
            user: { stellarWallet: { address: fixture.creator } },
         });
         (prisma.registeredKey.findFirst as jest.Mock).mockResolvedValue({
            keyAddress: fixture.contractId,
            creatorWallet: fixture.creator,
         });
         fetchSpy = jest
            .spyOn(global, 'fetch')
            .mockImplementation(fixtureFetch as typeof fetch);
      });

      afterEach(() => {
         fetchSpy.mockRestore();
         (prisma.registeredKey.findFirst as jest.Mock).mockReset();
      });

      it('returns the on-chain auction while keys remain', async () => {
         await expect(getKeyAuction('key-1')).resolves.toEqual({
            auctionPrice: '250',
            auctionSupply: 50,
            auctionSold: 13,
            auctionStatus: 'active',
         });
      });

      it('reports completed once the auction supply is sold', async () => {
         fetchSpy.mockImplementation(
            fetchWithAuction(auctionConfig(250, 50, 50))
         );

         const auction = await getKeyAuction('key-1');
         expect(auction.auctionStatus).toBe('completed');
         expect(auction.auctionSold).toBe(50);
      });

      it('reports not_configured when the contract has no auction for the key', async () => {
         fetchSpy.mockImplementation(fetchWithAuction(null));

         await expect(getKeyAuction('key-1')).resolves.toEqual({
            auctionPrice: '0',
            auctionSupply: 0,
            auctionSold: 0,
            auctionStatus: 'not_configured',
         });
      });

      it('caches the on-chain result like the fallback', async () => {
         await getKeyAuction('key-1');
         fetchSpy.mockClear();

         const cached = await getKeyAuction('key-1');
         expect(cached.auctionSold).toBe(13);
         expect(fetchSpy).not.toHaveBeenCalled();
      });

      it('falls back without throwing when RPC fails', async () => {
         fetchSpy.mockResolvedValue(
            new Response('unavailable', { status: 503 })
         );

         await expect(getKeyAuction('key-1')).resolves.toEqual({
            auctionPrice: '0',
            auctionSupply: 0,
            auctionSold: 0,
            auctionStatus: 'not_configured',
         });
      });
   });
});
