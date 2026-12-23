import { Keypair } from '@stellar/stellar-base';
import { prisma } from '../../utils/prisma.utils';
import {
   cacheGetJson,
   cacheInvalidate,
   cacheSetJson,
} from '../../utils/redis.utils';
import { resolveCreatorId } from '../whitelist/whitelist.service';
import {
   getCoCreatorDetail,
   invalidateCoCreatorCache,
   listActiveCoCreators,
   resolveCoCreatorKeyId,
} from './co-creators.service';

jest.mock('../../utils/prisma.utils', () => ({
   prisma: {
      keyCoCreator: {
         findMany: jest.fn(),
         findUnique: jest.fn(),
      },
   },
}));

jest.mock('../../utils/redis.utils', () => ({
   cacheGetJson: jest.fn(),
   cacheSetJson: jest.fn(),
   cacheInvalidate: jest.fn(),
}));

jest.mock('../../utils/logger.utils', () => ({
   logger: {
      debug: jest.fn(),
      info: jest.fn(),
      warn: jest.fn(),
      error: jest.fn(),
   },
}));

jest.mock('../whitelist/whitelist.service', () => ({
   resolveCreatorId: jest.fn(),
}));

const mockFindMany = prisma.keyCoCreator.findMany as jest.Mock;
const mockFindUnique = prisma.keyCoCreator.findUnique as jest.Mock;
const mockCacheGetJson = cacheGetJson as jest.Mock;
const mockCacheSetJson = cacheSetJson as jest.Mock;
const mockCacheInvalidate = cacheInvalidate as jest.Mock;
const mockResolveCreatorId = resolveCreatorId as jest.Mock;

const WALLET_A = Keypair.random().publicKey();
const WALLET_B = Keypair.random().publicKey();

describe('co-creators.service', () => {
   beforeEach(() => {
      jest.clearAllMocks();
      mockResolveCreatorId.mockResolvedValue('creator-1');
      mockCacheGetJson.mockResolvedValue(null);
      mockCacheSetJson.mockResolvedValue(undefined);
      mockCacheInvalidate.mockResolvedValue(undefined);
   });

   it('falls back to raw keyId when resolveCreatorId returns null', async () => {
      mockResolveCreatorId.mockResolvedValueOnce(null);
      await expect(resolveCoCreatorKeyId('raw-key')).resolves.toBe('raw-key');
   });

   it('lists active co-creators with share_bps and caches result for 60s', async () => {
      const addedA = new Date('2026-01-02T00:00:00.000Z');
      const addedB = new Date('2026-01-01T00:00:00.000Z');
      mockFindMany.mockResolvedValueOnce([
         {
            wallet: WALLET_A,
            role: 'producer',
            addedAt: addedA,
            shareBps: 6000,
         },
         {
            wallet: WALLET_B,
            role: 'designer',
            addedAt: addedB,
            shareBps: 4000,
         },
      ]);

      const result = await listActiveCoCreators('alice');

      expect(result).toEqual({
         key_id: 'creator-1',
         co_creators: [
            {
               wallet: WALLET_A,
               role: 'producer',
               added_at: addedA.toISOString(),
               share_bps: 6000,
            },
            {
               wallet: WALLET_B,
               role: 'designer',
               added_at: addedB.toISOString(),
               share_bps: 4000,
            },
         ],
      });
      const totalBps = result.co_creators.reduce(
         (sum, item) => sum + (item.share_bps ?? 0),
         0
      );
      expect(totalBps).toBe(10000);
      expect(mockFindMany).toHaveBeenCalledWith({
         where: { keyId: 'creator-1', active: true },
         orderBy: { addedAt: 'desc' },
         select: {
            wallet: true,
            role: true,
            addedAt: true,
            shareBps: true,
         },
      });
      expect(mockCacheSetJson).toHaveBeenCalledWith(
         expect.stringContaining('creator-1'),
         result,
         60
      );
   });

   it('returns cached list without querying Prisma', async () => {
      const cached = { key_id: 'creator-1', co_creators: [] };
      mockCacheGetJson.mockResolvedValueOnce(cached);

      await expect(listActiveCoCreators('alice')).resolves.toEqual(cached);
      expect(mockFindMany).not.toHaveBeenCalled();
   });

   it('tolerates Redis read/write errors when listing co-creators', async () => {
      mockCacheGetJson.mockRejectedValueOnce(new Error('redis down'));
      mockCacheSetJson.mockRejectedValueOnce(new Error('redis down'));
      mockFindMany.mockResolvedValueOnce([]);

      await expect(listActiveCoCreators('alice')).resolves.toEqual({
         key_id: 'creator-1',
         co_creators: [],
      });
   });

   it('returns co-creator detail including removed_at when inactive', async () => {
      const addedAt = new Date('2026-01-01T00:00:00.000Z');
      const removedAt = new Date('2026-02-01T00:00:00.000Z');
      mockFindUnique.mockResolvedValueOnce({
         keyId: 'creator-1',
         wallet: WALLET_A,
         role: 'editor',
         active: false,
         addedAt,
         removedAt,
         shareBps: 2500,
      });

      const detail = await getCoCreatorDetail('alice', ` ${WALLET_A} `);

      expect(detail).toEqual({
         key_id: 'creator-1',
         wallet: WALLET_A,
         role: 'editor',
         active: false,
         added_at: addedAt.toISOString(),
         removed_at: removedAt.toISOString(),
         share_bps: 2500,
      });
      expect(mockFindUnique).toHaveBeenCalledWith({
         where: {
            keyId_wallet: { keyId: 'creator-1', wallet: WALLET_A },
         },
         select: expect.objectContaining({
            keyId: true,
            wallet: true,
            shareBps: true,
         }),
      });
   });

   it('returns null when wallet is not a co-creator', async () => {
      mockFindUnique.mockResolvedValueOnce(null);
      await expect(getCoCreatorDetail('alice', WALLET_B)).resolves.toBeNull();
      expect(mockCacheSetJson).not.toHaveBeenCalled();
   });

   it('invalidates cached co-creator entries by key pattern', async () => {
      await invalidateCoCreatorCache('creator-1');
      expect(mockCacheInvalidate).toHaveBeenCalledWith(
         expect.stringContaining('creator-1')
      );
   });
});
