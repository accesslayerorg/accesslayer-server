jest.mock('../../../utils/prisma.utils', () => ({
   prisma: {
      creatorProfile: { findFirst: jest.fn() },
      curveUpdateSchedule: { findMany: jest.fn() },
      feeSchedule: {
         findUnique: jest.fn(),
         upsert: jest.fn(),
         update: jest.fn(),
      },
   },
}));

jest.mock('../../../utils/redis.utils', () => ({
   cacheGetJson: jest.fn().mockResolvedValue(null),
   cacheSetJson: jest.fn().mockResolvedValue(undefined),
}));

import { prisma } from '../../../utils/prisma.utils';
import {
   getKeyPrice,
   KeyNotFoundError as PriceKeyNotFoundError,
} from '../key-price.service';
import {
   getOraclePrice,
   KeyNotFoundError as OracleKeyNotFoundError,
} from '../oracle-price.service';
import { curveUpdateCacheKeys } from '../curve-updates.service';
import { feeAt } from '../fee-schedule.service';

describe('key-price, oracle-price, curve-updates, and fee-schedule services (#1546)', () => {
   beforeEach(() => {
      jest.clearAllMocks();
   });

   it('throws KeyNotFoundError when key is missing in getKeyPrice and getOraclePrice', async () => {
      (prisma.creatorProfile.findFirst as jest.Mock).mockResolvedValue(null);
      await expect(getKeyPrice('missing-key')).rejects.toThrow(
         PriceKeyNotFoundError
      );
      await expect(getOraclePrice('missing-key')).rejects.toThrow(
         OracleKeyNotFoundError
      );
   });

   it('computes feeAt across ledger schedules and builds curveUpdate cache keys', () => {
      const fee = feeAt(
         {
            keyId: 'k1',
            baseFeeBps: 100,
            targetFeeBps: 200,
            startLedger: 10,
            endLedger: 20,
         },
         15
      );
      expect(fee).toBeGreaterThanOrEqual(100);
      expect(curveUpdateCacheKeys).toBeDefined();
   });
});
