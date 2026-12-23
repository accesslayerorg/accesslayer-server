jest.mock('../../../utils/prisma.utils', () => ({
   prisma: {
      creatorProfile: { findFirst: jest.fn(), findMany: jest.fn() },
      buybackPool: { findUnique: jest.fn(), upsert: jest.fn() },
      buybackExecution: {
         findMany: jest.fn(),
         count: jest.fn(),
         create: jest.fn(),
         update: jest.fn(),
      },
      keyPosition: {
         findUnique: jest.fn(),
         update: jest.fn(),
         findMany: jest.fn(),
      },
   },
}));

jest.mock('../../../utils/redis.utils', () => ({
   cacheGetJson: jest.fn().mockResolvedValue(null),
   cacheSetJson: jest.fn().mockResolvedValue(undefined),
   getRedisClient: jest.fn().mockReturnValue(null),
}));

import { prisma } from '../../../utils/prisma.utils';
import {
   getBuybackPoolBalance,
   KeyNotFoundError,
} from '../buyback-pool.service';
import { buildKeyLeaderboardCacheKey } from '../key-leaderboard.service';
import {
   PositionFrozenError,
   PositionNotFoundError,
   assertPositionNotFrozen,
} from '../key-freeze.service';

describe('buyback-pool, key-leaderboard, and key-freeze services (#1544)', () => {
   beforeEach(() => {
      jest.clearAllMocks();
   });

   it('throws KeyNotFoundError when buyback pool key does not exist', async () => {
      (prisma.creatorProfile.findFirst as jest.Mock).mockResolvedValue(null);
      await expect(getBuybackPoolBalance('missing-key')).rejects.toThrow(
         KeyNotFoundError
      );
   });

   it('builds deterministic leaderboard cache keys', () => {
      expect(buildKeyLeaderboardCacheKey('volume_24h', 10)).toContain(
         'volume_24h'
      );
   });

   it('rejects frozen or missing positions in assertPositionNotFrozen', async () => {
      (prisma.keyPosition.findUnique as jest.Mock).mockResolvedValue(null);
      await expect(assertPositionNotFrozen('key-1', 'GABC')).rejects.toThrow(
         PositionNotFoundError
      );

      (prisma.keyPosition.findUnique as jest.Mock).mockResolvedValue({
         frozen: true,
      });
      await expect(assertPositionNotFrozen('key-1', 'GABC')).rejects.toThrow(
         PositionFrozenError
      );
   });
});
