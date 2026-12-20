jest.mock('../../utils/prisma.utils', () => ({
   prisma: {
      creatorProfile: { findFirst: jest.fn() },
      spotlight: { findFirst: jest.fn() },
      $transaction: jest.fn(),
      $queryRaw: jest.fn(),
   },
}));

jest.mock('../../utils/redis.utils', () => ({
   cacheGetJson: jest.fn(async () => null),
   cacheSetJson: jest.fn(async () => undefined),
   cacheInvalidate: jest.fn(async () => undefined),
}));

jest.mock('../price-stream/price-stream.gateway', () => ({
   broadcastSpotlightOutbid: jest.fn(),
}));

import { prisma } from '../../utils/prisma.utils';
import { cacheInvalidate } from '../../utils/redis.utils';
import { broadcastSpotlightOutbid } from '../price-stream/price-stream.gateway';
import {
   placeSpotlightBid,
   getSpotlightBidsForCurrentEpoch,
   getMySpotlightBidForCurrentEpoch,
   BidTooLowError,
   SpotlightEpochNotActiveError,
} from './spotlight-bids.service';

const mockPrisma = prisma as unknown as {
   creatorProfile: { findFirst: jest.Mock };
   spotlight: { findFirst: jest.Mock };
   $transaction: jest.Mock;
   $queryRaw: jest.Mock;
};

describe('spotlight-bids.service', () => {
   beforeEach(() => {
      jest.clearAllMocks();
      mockPrisma.creatorProfile.findFirst.mockResolvedValue({ id: 'creator-1' });
      mockPrisma.spotlight.findFirst.mockResolvedValue({
         id: 'epoch-1',
         keyId: 'creator-1',
         endsAt: new Date(Date.now() + 60_000),
      });
   });

   it('rejects bid when amount does not exceed current highest', async () => {
      mockPrisma.$transaction.mockImplementation(async (fn: any) =>
         fn({
            $queryRaw: jest.fn().mockResolvedValue([
               { id: 'b1', wallet: 'GAAA', amount: '10.0000000' },
            ]),
         })
      );

      await expect(
         placeSpotlightBid({ keyId: 'creator-1', wallet: 'GBBB', amount: '10.0000000' })
      ).rejects.toBeInstanceOf(BidTooLowError);
      expect(broadcastSpotlightOutbid).not.toHaveBeenCalled();
   });

   it('stores bid with key_id, wallet, amount, epoch_id and emits outbid event', async () => {
      const txQueryRaw = jest.fn()
         .mockResolvedValueOnce([{ id: 'b1', wallet: 'GOLD', amount: '10.0000000' }])
         .mockResolvedValueOnce([{
            id: 'b2',
            keyId: 'creator-1',
            wallet: 'GNEW',
            amount: '12.5000000',
            epochId: 'epoch-1',
            createdAt: new Date('2026-01-01T00:00:00Z'),
         }]);
      mockPrisma.$transaction.mockImplementation(async (fn: any) => fn({ $queryRaw: txQueryRaw }));

      const result = await placeSpotlightBid({
         keyId: 'creator-1',
         wallet: 'GNEW',
         amount: '12.5',
      });

      expect(result.bid).toMatchObject({
         key_id: 'creator-1',
         wallet: 'GNEW',
         amount: '12.5000000',
         epoch_id: 'epoch-1',
      });
      expect(txQueryRaw).toHaveBeenCalledTimes(2);
      expect(String(txQueryRaw.mock.calls[1][0])).toContain('INSERT INTO "key_spotlight_bids"');
      expect(broadcastSpotlightOutbid).toHaveBeenCalledWith(expect.objectContaining({
         key_id: 'creator-1',
         epoch_id: 'epoch-1',
         outbid_wallet: 'GOLD',
         new_highest_wallet: 'GNEW',
         new_highest_amount: '12.5000000',
      }));
      expect(cacheInvalidate).toHaveBeenCalled();
   });

   it('returns bids for current epoch sorted by amount desc', async () => {
      mockPrisma.$queryRaw.mockResolvedValueOnce([
         { id: 'b2', keyId: 'creator-1', wallet: 'G2', amount: '20.0000000', epochId: 'epoch-1', createdAt: new Date('2026-01-02T00:00:00Z') },
         { id: 'b1', keyId: 'creator-1', wallet: 'G1', amount: '10.0000000', epochId: 'epoch-1', createdAt: new Date('2026-01-01T00:00:00Z') },
      ]);

      const res = await getSpotlightBidsForCurrentEpoch('creator-1');

      expect(res.epoch_id).toBe('epoch-1');
      expect(res.items.map(i => i.amount)).toEqual(['20.0000000', '10.0000000']);
      expect(String(mockPrisma.$queryRaw.mock.calls[0][0])).toContain('ORDER BY "amount" DESC');
   });

   it('returns requesting wallet active bid for current epoch', async () => {
      mockPrisma.$queryRaw.mockResolvedValueOnce([
         { id: 'b2', keyId: 'creator-1', wallet: 'GME', amount: '15.0000000', epochId: 'epoch-1', createdAt: new Date('2026-01-02T00:00:00Z') },
      ]);

      const res = await getMySpotlightBidForCurrentEpoch('creator-1', 'GME');

      expect(res.bid).toMatchObject({
         wallet: 'GME',
         amount: '15.0000000',
         epoch_id: 'epoch-1',
      });
      expect(String(mockPrisma.$queryRaw.mock.calls[0][0])).toContain('AND "wallet" =');
   });

   it('throws when no active spotlight epoch exists', async () => {
      mockPrisma.spotlight.findFirst.mockResolvedValueOnce(null);
      await expect(
         placeSpotlightBid({ keyId: 'creator-1', wallet: 'GNEW', amount: '1' })
      ).rejects.toBeInstanceOf(SpotlightEpochNotActiveError);
   });
});
