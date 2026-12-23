jest.mock('../../../utils/prisma.utils', () => ({
   prisma: {
      creatorProfile: { findFirst: jest.fn(), findMany: jest.fn() },
      keySubscription: { findFirst: jest.fn(), upsert: jest.fn() },
   },
}));

jest.mock('../../../utils/redis.utils', () => ({
   cacheGetJson: jest.fn().mockResolvedValue(null),
   cacheSetJson: jest.fn().mockResolvedValue(undefined),
}));

import { prisma } from '../../../utils/prisma.utils';
import { getSunsetWatchList } from '../key-sunset-watch.service';
import {
   getSubscriptionStatus,
   SubscriptionStatusError,
} from '../subscription-status.service';

describe('key-sunset-watch and subscription-status services (#1545)', () => {
   beforeEach(() => {
      jest.clearAllMocks();
   });

   it('returns empty sunset watch list when no keys are near sunset', async () => {
      (prisma.creatorProfile.findMany as jest.Mock).mockResolvedValue([]);
      const result = await getSunsetWatchList({});
      expect(result.items).toEqual([]);
   });

   it('rejects invalid wallet in getSubscriptionStatus', async () => {
      (prisma.creatorProfile.findFirst as jest.Mock).mockResolvedValue(null);
      await expect(getSubscriptionStatus('key-1', 'GABC')).rejects.toThrow(
         SubscriptionStatusError
      );
   });
});
