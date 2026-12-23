jest.mock('../../../utils/prisma.utils', () => ({
   prisma: {
      creatorProfile: { findFirst: jest.fn() },
      keyRetirement: { findMany: jest.fn() },
      keyRelaunch: { findMany: jest.fn() },
      keyProposal: { findMany: jest.fn(), findFirst: jest.fn() },
      holderMilestone: { findMany: jest.fn() },
   },
}));

jest.mock('../../../utils/redis.utils', () => ({
   cacheGetJson: jest.fn().mockResolvedValue(null),
   cacheSetJson: jest.fn().mockResolvedValue(undefined),
}));

import { prisma } from '../../../utils/prisma.utils';
import { keyRetirementCacheKey } from '../key-retirement.service';
import { getKeyRelaunchHistory } from '../key-relaunch.service';
import { getKeyProposals, KeyNotFoundError } from '../key-proposals.service';
import { HOLDER_MILESTONE_DAYS } from '../holder-milestones.service';

describe('key-retirement, key-relaunch, key-proposals, and holder-milestones services (#1547)', () => {
   beforeEach(() => {
      jest.clearAllMocks();
   });

   it('builds retirement cache key and exposes milestone thresholds', () => {
      expect(keyRetirementCacheKey('key-1')).toContain('key-1');
      expect(HOLDER_MILESTONE_DAYS).toContain(30);
   });

   it('throws KeyNotFoundError when key is missing in getKeyProposals', async () => {
      (prisma.creatorProfile.findFirst as jest.Mock).mockResolvedValue(null);
      await expect(getKeyProposals('missing-key')).rejects.toThrow(
         KeyNotFoundError
      );
   });

   it('returns empty relaunch history when no events exist', async () => {
      (prisma.keyRelaunch.findMany as jest.Mock).mockResolvedValue([]);
      const history = await getKeyRelaunchHistory('key-1');
      expect(Array.isArray(history)).toBe(true);
   });
});
