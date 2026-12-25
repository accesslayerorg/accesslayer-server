import { prisma } from '../../utils/prisma.utils';
import { cacheGetJson, cacheSetJson } from '../../utils/redis.utils';
import {
   getLastSecondaryTradePrice,
   getSecondaryTradePrices,
   SECONDARY_PRICES_CACHE_TTL_SECONDS,
} from './invoice-secondary-prices.service';

jest.mock('../../utils/prisma.utils', () => ({
   prisma: {
      secondaryTradePrice: {
         findMany: jest.fn(),
         findFirst: jest.fn(),
      },
   },
}));

jest.mock('../../utils/redis.utils', () => ({
   cacheGetJson: jest.fn(),
   cacheSetJson: jest.fn(),
}));

const mockFindMany = prisma.secondaryTradePrice.findMany as jest.Mock;
const mockFindFirst = prisma.secondaryTradePrice.findFirst as jest.Mock;
const mockCacheGet = cacheGetJson as jest.Mock;
const mockCacheSet = cacheSetJson as jest.Mock;

beforeEach(() => {
   jest.clearAllMocks();
   mockCacheGet.mockResolvedValue(null);
   mockCacheSet.mockResolvedValue(undefined);
});

describe('secondary trade prices', () => {
   it('returns the latest N trades in chronological order', async () => {
      mockFindMany.mockResolvedValue([
         {
            price: '300',
            amount: '3',
            timestamp: new Date('2026-01-03T00:00:00Z'),
         },
         {
            price: '200',
            amount: '2',
            timestamp: new Date('2026-01-02T00:00:00Z'),
         },
      ]);

      await expect(getSecondaryTradePrices('invoice-1', 2)).resolves.toEqual([
         {
            price: '200',
            amount: '2',
            timestamp: '2026-01-02T00:00:00.000Z',
         },
         {
            price: '300',
            amount: '3',
            timestamp: '2026-01-03T00:00:00.000Z',
         },
      ]);
      expect(mockFindMany).toHaveBeenCalledWith({
         where: { invoiceId: 'invoice-1' },
         orderBy: [
            { timestamp: 'desc' },
            { ledger: 'desc' },
            { transactionIndex: 'desc' },
            { eventIndex: 'desc' },
         ],
         take: 2,
      });
      expect(mockCacheSet).toHaveBeenCalledWith(
         'invoice:secondary-prices:invoice-1:history:2',
         expect.any(Array),
         SECONDARY_PRICES_CACHE_TTL_SECONDS
      );
   });

   it('returns an empty list for an invoice with no trades', async () => {
      mockFindMany.mockResolvedValue([]);

      await expect(getSecondaryTradePrices('invoice-2', 20)).resolves.toEqual(
         []
      );
   });

   it('returns the most recent trade price', async () => {
      mockFindFirst.mockResolvedValue({ price: '900' });

      await expect(getLastSecondaryTradePrice('invoice-1')).resolves.toEqual({
         price: '900',
      });
      expect(mockFindFirst).toHaveBeenCalledWith({
         where: { invoiceId: 'invoice-1' },
         orderBy: [
            { timestamp: 'desc' },
            { ledger: 'desc' },
            { transactionIndex: 'desc' },
            { eventIndex: 'desc' },
         ],
         select: { price: true },
      });
   });

   it('caches a missing last price as a cacheable value', async () => {
      mockFindFirst.mockResolvedValue(null);

      await expect(getLastSecondaryTradePrice('invoice-2')).resolves.toBeNull();
      expect(mockCacheSet).toHaveBeenCalledWith(
         'invoice:secondary-prices:invoice-2:last',
         { price: null },
         SECONDARY_PRICES_CACHE_TTL_SECONDS
      );
   });
});
