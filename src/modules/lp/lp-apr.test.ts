import { prisma } from '../../utils/prisma.utils';
import {
   DEFAULT_APR_WINDOW_SECONDS,
   getLpPoolSummary,
   MIN_APR_OBSERVATION_SECONDS,
} from './lp.service';

jest.mock('../../utils/prisma.utils', () => ({
   prisma: {
      lpPosition: { findMany: jest.fn() },
      lpRewardAccrual: { aggregate: jest.fn() },
   },
}));

const positions = prisma.lpPosition.findMany as unknown as jest.Mock;
const aggregate = prisma.lpRewardAccrual.aggregate as unknown as jest.Mock;

const DAY = 24 * 60 * 60;
const YEAR = 365 * DAY;
const now = new Date('2026-12-20T00:00:00Z');
const ago = (seconds: number) => new Date(now.getTime() - seconds * 1000);

function position(amount: number, share: number, ageSeconds: number) {
   return {
      amount,
      sharePercent: share,
      createdAt: ago(ageSeconds),
   };
}

function accrued(sum: number | null, count = 1) {
   aggregate.mockResolvedValue({
      _sum: { amount: sum },
      _count: { _all: count },
   });
}

describe('getLpPoolSummary windowed APR', () => {
   beforeEach(() => jest.clearAllMocks());

   it('annualizes the rewards of the default window against the pool amount', async () => {
      positions.mockResolvedValue([
         position(1000, 60, 30 * DAY),
         position(500, 40, 30 * DAY),
      ]);
      accrued(3); // 3 reward units over 7 days on a pool of 1500
      const result = await getLpPoolSummary('key-1', undefined, now);
      const expected = (3 / 1500) * (YEAR / (7 * DAY)) * 100;
      expect(result.estimatedApr).toBeCloseTo(expected, 9);
      expect(result.aprWindow).toEqual({
         seconds: 7 * DAY,
         from: ago(7 * DAY).toISOString(),
         to: now.toISOString(),
      });
      expect(result.totalPoolSize).toBe('100');
      expect(aggregate.mock.calls[0][0].where).toEqual({
         keyId: 'key-1',
         recordedAt: { gte: ago(DEFAULT_APR_WINDOW_SECONDS), lte: now },
      });
   });

   it('reflects only the chosen window when the reward rate changes', async () => {
      positions.mockResolvedValue([position(1000, 100, 60 * DAY)]);
      // A short window that saw a high rate, a long window that averages it out.
      accrued(10);
      const short = await getLpPoolSummary('key-1', 1 * DAY, now);
      accrued(10);
      const long = await getLpPoolSummary('key-1', 30 * DAY, now);
      expect(short.aprWindow!.seconds).toBe(1 * DAY);
      expect(long.aprWindow!.seconds).toBe(30 * DAY);
      expect(short.estimatedApr!).toBeCloseTo(30 * long.estimatedApr!, 6);
   });

   it('uses the pool age when the pool is younger than the window', async () => {
      positions.mockResolvedValue([position(1000, 100, 2 * DAY)]);
      accrued(2);
      const result = await getLpPoolSummary('key-1', 7 * DAY, now);
      expect(result.aprWindow!.seconds).toBe(2 * DAY);
      expect(result.estimatedApr).toBeCloseTo(
         (2 / 1000) * (YEAR / (2 * DAY)) * 100,
         9
      );
   });

   it('returns no value for an empty pool', async () => {
      positions.mockResolvedValue([]);
      await expect(getLpPoolSummary('key-1', undefined, now)).resolves.toEqual({
         keyId: 'key-1',
         totalPoolSize: '0',
         estimatedApr: null,
         aprWindow: null,
      });
      expect(aggregate).not.toHaveBeenCalled();
   });

   it('returns no value when the pool amount is zero', async () => {
      positions.mockResolvedValue([position(0, 100, 10 * DAY)]);
      expect(
         (await getLpPoolSummary('key-1', undefined, now)).estimatedApr
      ).toBeNull();
   });

   it('returns no value with less than an hour of history', async () => {
      positions.mockResolvedValue([
         position(1000, 100, MIN_APR_OBSERVATION_SECONDS - 1),
      ]);
      const result = await getLpPoolSummary('key-1', undefined, now);
      expect(result.estimatedApr).toBeNull();
      expect(aggregate).not.toHaveBeenCalled();
   });

   it('does not report a high yield for a pool with no recent accrual', async () => {
      positions.mockResolvedValue([position(1000, 100, 30 * DAY)]);
      accrued(null, 0);
      const result = await getLpPoolSummary('key-1', undefined, now);
      expect(result.estimatedApr).toBeNull();
      expect(result.aprWindow).toBeNull();
   });
});
