import { prisma } from '../utils/prisma.utils';
import {
   exactTradeValue,
   HourlyAggregator,
} from './hourly-aggregator.worker';

jest.mock('../utils/prisma.utils', () => ({
   prisma: {
      trade: { findMany: jest.fn() },
      tradeHourlyStat: { findMany: jest.fn(), upsert: jest.fn() },
   },
}));

const tradeFindMany = prisma.trade.findMany as unknown as jest.Mock;
const statFindMany = prisma.tradeHourlyStat.findMany as unknown as jest.Mock;

const HOUR = 60 * 60 * 1000;
const t0 = Date.UTC(2026, 10, 24, 0, 0, 0);

function trade(
   creatorId: string,
   quantity: string,
   price: string,
   at: number
) {
   return { creatorId, quantity, price, timestamp: new Date(at) };
}

beforeEach(() => jest.clearAllMocks());

describe('exactTradeValue', () => {
   it('multiplies without floating point error', () => {
      expect(exactTradeValue('0.1', '0.2').toFixed(2)).toBe('0.02');
      expect(exactTradeValue('3', '0.0000001').toFixed(7)).toBe('0.0000003');
   });

   it('is exact for values far beyond Number.MAX_SAFE_INTEGER', () => {
      const value = exactTradeValue('123456789012345678', '987654321');
      expect(value.toFixed(0)).toBe('121932631124828531222374638');
   });

   it('treats non-numeric values as zero', () => {
      expect(exactTradeValue('abc', '5').toFixed(0)).toBe('0');
      expect(exactTradeValue('5', '').toFixed(0)).toBe('0');
      expect(exactTradeValue('-5', '5').toFixed(0)).toBe('0');
   });
});

describe('HourlyAggregator.aggregateRange', () => {
   it('sums the exact trade values of each hourly bucket', async () => {
      tradeFindMany.mockResolvedValue([
         trade('k1', '0.1', '0.2', t0 + 1000),
         trade('k1', '0.2', '0.1', t0 + 2000),
         trade('k1', '1', '1', t0 + HOUR + 1),
      ]);
      const result = await HourlyAggregator.aggregateRange(
         new Date(t0),
         new Date(t0 + 2 * HOUR)
      );
      expect(result).toHaveLength(2);
      expect(result[0]).toMatchObject({
         keyId: 'k1',
         trades: 2,
         volumeExact: '0.0400000',
      });
      expect(result[1]).toMatchObject({ trades: 1, volumeExact: '1.0000000' });
   });

   it('keeps very large and fractional totals exact', async () => {
      tradeFindMany.mockResolvedValue([
         trade('k1', '9007199254740993', '1', t0),
         trade('k1', '1', '0.1234567', t0 + 1),
      ]);
      const [bucket] = await HourlyAggregator.aggregateRange(
         new Date(t0),
         new Date(t0 + HOUR)
      );
      expect(bucket.volumeExact).toBe('9007199254740993.1234567');
   });

   it('uses no per-trade float rounding: a bucket equals the exact sum of values', async () => {
      const trades = Array.from({ length: 1000 }, (_, i) =>
         trade('k1', '0.1', '0.1', t0 + i)
      );
      tradeFindMany.mockResolvedValue(trades);
      const [bucket] = await HourlyAggregator.aggregateRange(
         new Date(t0),
         new Date(t0 + HOUR)
      );
      expect(bucket.trades).toBe(1000);
      expect(bucket.volumeExact).toBe('10.0000000');
   });
});

describe('HourlyAggregator.verifyRange', () => {
   it('reports no mismatch when stored buckets are exact', async () => {
      tradeFindMany.mockResolvedValue([trade('k1', '0.1', '0.2', t0)]);
      statFindMany.mockResolvedValue([
         { keyId: 'k1', bucketStart: new Date(t0), trades: 1, volume: '0.02' },
      ]);
      await expect(
         HourlyAggregator.verifyRange(new Date(t0), new Date(t0))
      ).resolves.toEqual([]);
   });

   it('reports drifted and missing buckets', async () => {
      tradeFindMany.mockResolvedValue([
         trade('k1', '0.1', '0.2', t0),
         trade('k2', '1', '1', t0),
      ]);
      statFindMany.mockResolvedValue([
         { keyId: 'k1', bucketStart: new Date(t0), trades: 1, volume: '0.0200001' },
      ]);
      const result = await HourlyAggregator.verifyRange(new Date(t0), new Date(t0));
      expect(result).toEqual([
         { keyId: 'k1', bucketStart: new Date(t0), expected: '0.0200000', stored: '0.0200001' },
         { keyId: 'k2', bucketStart: new Date(t0), expected: '1.0000000', stored: null },
      ]);
   });
});
