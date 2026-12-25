import { prisma } from '../utils/prisma.utils';
import {
   BUCKET_WRITE_CHUNK_SIZE,
   exactTradeValue,
   HourlyAggregator,
} from './hourly-aggregator.worker';

jest.mock('../utils/prisma.utils', () => ({
   prisma: {
      $executeRaw: jest.fn().mockResolvedValue(1),
      trade: { findMany: jest.fn() },
      tradeHourlyStat: { findMany: jest.fn() },
   },
}));

const executeRaw = prisma.$executeRaw as unknown as jest.Mock;
const tradeFindMany = prisma.trade.findMany as unknown as jest.Mock;
const statFindMany = prisma.tradeHourlyStat.findMany as unknown as jest.Mock;

const HOUR = 60 * 60 * 1000;
const t0 = Date.UTC(2026, 10, 24, 0, 0, 0);

function trade(creatorId: string, quantity: string, price: string, at: number) {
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
      tradeFindMany.mockResolvedValueOnce(trades).mockResolvedValueOnce([]);
      const [bucket] = await HourlyAggregator.aggregateRange(
         new Date(t0),
         new Date(t0 + HOUR)
      );
      expect(bucket.trades).toBe(1000);
      expect(bucket.volumeExact).toBe('10.0000000');
   });
});

describe('HourlyAggregator.writeBuckets', () => {
   function buckets(count: number) {
      return Array.from({ length: count }, (_, i) => ({
         keyId: `k${i}`,
         bucketStart: new Date(t0),
         trades: 1,
         volume: 1,
         volumeExact: '1.0000000',
      }));
   }

   it('writes nothing for no buckets', async () => {
      await HourlyAggregator.writeBuckets([]);
      expect(executeRaw).not.toHaveBeenCalled();
   });

   it('uses one statement for a small hour', async () => {
      await HourlyAggregator.writeBuckets(buckets(10));
      expect(executeRaw).toHaveBeenCalledTimes(1);
   });

   it('uses a small fixed number of statements for many buckets', async () => {
      const count = BUCKET_WRITE_CHUNK_SIZE * 2 + 200;
      await HourlyAggregator.writeBuckets(buckets(count));
      expect(executeRaw).toHaveBeenCalledTimes(3);
   });

   it('upserts so a rerun produces identical rows', async () => {
      await HourlyAggregator.writeBuckets(buckets(2));
      const sql = executeRaw.mock.calls[0][0];
      expect(sql.strings.join(' ')).toContain(
         'ON CONFLICT ("keyId", "bucketStart") DO UPDATE'
      );
      // Same input twice gives the same statement values apart from generated ids.
      await HourlyAggregator.writeBuckets(buckets(2));
      const strip = (call: { values: unknown[] }) =>
         call.values.filter((_, i) => i % 5 !== 0);
      expect(strip(executeRaw.mock.calls[1][0])).toEqual(
         strip(executeRaw.mock.calls[0][0])
      );
   });

   it('is used by aggregateRange and returns the same result shape', async () => {
      tradeFindMany.mockResolvedValue([trade('k1', '2', '10', t0)]);
      const result = await HourlyAggregator.aggregateRange(
         new Date(t0),
         new Date(t0 + HOUR)
      );
      expect(result).toEqual([
         {
            keyId: 'k1',
            bucketStart: new Date(t0),
            trades: 1,
            volume: 20,
            volumeExact: '20.0000000',
         },
      ]);
      expect(executeRaw).toHaveBeenCalledTimes(1);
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
         {
            keyId: 'k1',
            bucketStart: new Date(t0),
            trades: 1,
            volume: '0.0200001',
         },
      ]);
      const result = await HourlyAggregator.verifyRange(
         new Date(t0),
         new Date(t0)
      );
      expect(result).toEqual([
         {
            keyId: 'k1',
            bucketStart: new Date(t0),
            expected: '0.0200000',
            stored: '0.0200001',
         },
         {
            keyId: 'k2',
            bucketStart: new Date(t0),
            expected: '1.0000000',
            stored: null,
         },
      ]);
   });
});
