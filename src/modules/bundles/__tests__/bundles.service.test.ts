// src/modules/bundles/__tests__/bundles.service.test.ts
// Covers the acceptance criteria of issue #1536.

jest.mock('../../../utils/prisma.utils', () => ({
   prisma: {
      creatorProfile: { findMany: jest.fn() },
      bundle: {
         create: jest.fn(),
         findUnique: jest.fn(),
         update: jest.fn(),
         updateMany: jest.fn(),
      },
   },
}));

jest.mock('../../keys/key-fees.service', () => ({
   getKeyFees: jest.fn(async () => ({
      protocolFeeBps: 0,
      creatorRoyaltyBuyBps: 0,
      creatorRoyaltySellBps: 0,
   })),
}));

jest.mock('../bundle-buy.service', () => ({
   bundleBuyGateway: { submitBundleBuy: jest.fn() },
}));

import { prisma } from '../../../utils/prisma.utils';
import { computeBuyCost } from '../../../utils/pricing.utils';
import { bundleBuyGateway } from '../bundle-buy.service';
import {
   BundleExpiredError,
   BundleKeyNotTradeableError,
   BundleNotPurchasableError,
   createBundle,
   expireDueBundles,
   getBundleDetails,
   purchaseBundle,
} from '../bundles.service';

const mockPrisma = prisma as unknown as {
   creatorProfile: { findMany: jest.Mock };
   bundle: {
      create: jest.Mock;
      findUnique: jest.Mock;
      update: jest.Mock;
      updateMany: jest.Mock;
   };
};
const mockGateway = bundleBuyGateway as unknown as { submitBundleBuy: jest.Mock };

const FUTURE = new Date(Date.now() + 60 * 60 * 1000);
const PAST = new Date(Date.now() - 60 * 60 * 1000);

function tradeableKey(id: string, supply = 10) {
   return { id, tradingPaused: false, deprecatedAt: null, circulatingSupply: supply };
}

function bundleRow(overrides: Record<string, unknown> = {}) {
   return {
      id: 'bundle_1',
      keyIds: ['key_a', 'key_b'],
      discountBps: 1000,
      expiryAt: FUTURE,
      status: 'active',
      createdBy: 'GCREATOR',
      purchasedBy: null,
      purchasedAt: null,
      txHash: null,
      ...overrides,
   };
}

beforeEach(() => {
   jest.clearAllMocks();
});

describe('createBundle: every key must be active and tradeable', () => {
   it('creates the bundle when all keys are tradeable', async () => {
      mockPrisma.creatorProfile.findMany.mockResolvedValue([
         tradeableKey('key_a'),
         tradeableKey('key_b'),
      ]);
      mockPrisma.bundle.create.mockResolvedValue(bundleRow());

      await createBundle({
         keyIds: ['key_a', 'key_b'],
         discountBps: 1000,
         expiryAt: FUTURE,
         createdBy: 'GCREATOR',
      });

      expect(mockPrisma.bundle.create).toHaveBeenCalledTimes(1);
   });

   it.each([
      ['trading-paused', { ...tradeableKey('key_b'), tradingPaused: true }],
      ['deprecated', { ...tradeableKey('key_b'), deprecatedAt: new Date() }],
   ])('rejects a %s key and names it', async (_label, badKey) => {
      mockPrisma.creatorProfile.findMany.mockResolvedValue([tradeableKey('key_a'), badKey]);

      await expect(
         createBundle({
            keyIds: ['key_a', 'key_b'],
            discountBps: 1000,
            expiryAt: FUTURE,
            createdBy: 'GCREATOR',
         })
      ).rejects.toThrow(BundleKeyNotTradeableError);
      expect(mockPrisma.bundle.create).not.toHaveBeenCalled();
   });

   it('rejects a key id that does not exist', async () => {
      mockPrisma.creatorProfile.findMany.mockResolvedValue([tradeableKey('key_a')]);

      await expect(
         createBundle({
            keyIds: ['key_a', 'key_missing'],
            discountBps: 1000,
            expiryAt: FUTURE,
            createdBy: 'GCREATOR',
         })
      ).rejects.toThrow(/key_missing/);
   });
});

describe('getBundleDetails: discounted prices per key', () => {
   it('applies discount_bps to each leg and totals them', async () => {
      mockPrisma.bundle.findUnique.mockResolvedValue(bundleRow({ discountBps: 2500 }));
      mockPrisma.creatorProfile.findMany.mockResolvedValue([
         tradeableKey('key_a', 10),
         tradeableKey('key_b', 40),
      ]);

      const details = await getBundleDetails('bundle_1');

      // Independently computed expectation, not a copy of the implementation.
      const grossA = computeBuyCost(10, 1, 0);
      const grossB = computeBuyCost(40, 1, 0);
      const expectA = (grossA * 7500n) / 10000n;
      const expectB = (grossB * 7500n) / 10000n;

      expect(details.legs).toHaveLength(2);
      expect(details.legs[0]).toMatchObject({
         key_id: 'key_a',
         gross_cost_stroops: grossA.toString(),
         discounted_cost_stroops: expectA.toString(),
      });
      expect(details.legs[1]!.discounted_cost_stroops).toBe(expectB.toString());
      expect(details.total_stroops).toBe((expectA + expectB).toString());
      expect(details.gross_total_stroops).toBe((grossA + grossB).toString());
      expect(details.savings_stroops).toBe(
         (grossA + grossB - expectA - expectB).toString()
      );
   });

   it('charges full price at a zero discount', async () => {
      mockPrisma.bundle.findUnique.mockResolvedValue(bundleRow({ discountBps: 0 }));
      mockPrisma.creatorProfile.findMany.mockResolvedValue([tradeableKey('key_a', 10)]);

      const details = await getBundleDetails('bundle_1');

      expect(details.total_stroops).toBe(details.gross_total_stroops);
      expect(details.savings_stroops).toBe('0');
   });

   it('reports a past-expiry bundle as expired before the sweep runs', async () => {
      mockPrisma.bundle.findUnique.mockResolvedValue(
         bundleRow({ expiryAt: PAST, status: 'active' })
      );
      mockPrisma.creatorProfile.findMany.mockResolvedValue([tradeableKey('key_a')]);

      await expect(getBundleDetails('bundle_1')).resolves.toMatchObject({
         status: 'expired',
      });
   });
});

describe('purchaseBundle', () => {
   it('settles once for the whole bundle and records the hash', async () => {
      mockPrisma.bundle.findUnique.mockResolvedValue(bundleRow({ discountBps: 1000 }));
      mockPrisma.creatorProfile.findMany.mockResolvedValue([
         tradeableKey('key_a', 10),
         tradeableKey('key_b', 20),
      ]);
      mockPrisma.bundle.updateMany.mockResolvedValue({ count: 1 });
      mockGateway.submitBundleBuy.mockResolvedValue({ transactionHash: 'abc123' });

      const result = await purchaseBundle({
         bundleId: 'bundle_1',
         walletAddress: 'GBUYER',
      });

      // Atomicity is one transaction, not a loop over legs.
      expect(mockGateway.submitBundleBuy).toHaveBeenCalledTimes(1);
      expect(mockGateway.submitBundleBuy.mock.calls[0][0].legs).toHaveLength(2);
      expect(result.transactionHash).toBe('abc123');
      expect(mockPrisma.bundle.update).toHaveBeenCalledWith({
         where: { id: 'bundle_1' },
         data: { txHash: 'abc123' },
      });
   });

   it('marks the bundle purchased on success', async () => {
      mockPrisma.bundle.findUnique.mockResolvedValue(bundleRow());
      mockPrisma.creatorProfile.findMany.mockResolvedValue([
         tradeableKey('key_a'),
         tradeableKey('key_b'),
      ]);
      mockPrisma.bundle.updateMany.mockResolvedValue({ count: 1 });
      mockGateway.submitBundleBuy.mockResolvedValue({ transactionHash: 'tx' });

      await purchaseBundle({ bundleId: 'bundle_1', walletAddress: 'GBUYER' });

      expect(mockPrisma.bundle.updateMany).toHaveBeenCalledWith(
         expect.objectContaining({
            where: { id: 'bundle_1', status: 'active' },
            data: expect.objectContaining({
               status: 'purchased',
               purchasedBy: 'GBUYER',
            }),
         })
      );
   });

   it('releases the claim and settles nothing when the transaction fails', async () => {
      mockPrisma.bundle.findUnique.mockResolvedValue(bundleRow());
      mockPrisma.creatorProfile.findMany.mockResolvedValue([
         tradeableKey('key_a'),
         tradeableKey('key_b'),
      ]);
      mockPrisma.bundle.updateMany.mockResolvedValue({ count: 1 });
      mockGateway.submitBundleBuy.mockRejectedValue(new Error('leg 2 failed'));

      await expect(
         purchaseBundle({ bundleId: 'bundle_1', walletAddress: 'GBUYER' })
      ).rejects.toThrow('leg 2 failed');

      // The offer goes back to active; no partial leg is left behind, and no
      // tx hash is written.
      expect(mockPrisma.bundle.updateMany).toHaveBeenLastCalledWith(
         expect.objectContaining({
            data: expect.objectContaining({
               status: 'active',
               purchasedBy: null,
            }),
         })
      );
      expect(mockPrisma.bundle.update).not.toHaveBeenCalled();
   });

   it('rejects an expired bundle with BundleExpiredError', async () => {
      mockPrisma.bundle.findUnique.mockResolvedValue(bundleRow({ expiryAt: PAST }));
      mockPrisma.bundle.updateMany.mockResolvedValue({ count: 1 });

      await expect(
         purchaseBundle({ bundleId: 'bundle_1', walletAddress: 'GBUYER' })
      ).rejects.toThrow(BundleExpiredError);
      expect(mockGateway.submitBundleBuy).not.toHaveBeenCalled();
   });

   it('rejects a bundle that has already been purchased', async () => {
      mockPrisma.bundle.findUnique.mockResolvedValue(
         bundleRow({ status: 'purchased' })
      );

      await expect(
         purchaseBundle({ bundleId: 'bundle_1', walletAddress: 'GBUYER' })
      ).rejects.toThrow(BundleNotPurchasableError);
      expect(mockGateway.submitBundleBuy).not.toHaveBeenCalled();
   });

   it('loses the race rather than double-settling when another buyer claims first', async () => {
      mockPrisma.bundle.findUnique.mockResolvedValue(bundleRow());
      mockPrisma.creatorProfile.findMany.mockResolvedValue([
         tradeableKey('key_a'),
         tradeableKey('key_b'),
      ]);
      // The conditional claim matches no row: someone else got there first.
      mockPrisma.bundle.updateMany.mockResolvedValue({ count: 0 });

      await expect(
         purchaseBundle({ bundleId: 'bundle_1', walletAddress: 'GBUYER' })
      ).rejects.toThrow(BundleNotPurchasableError);
      expect(mockGateway.submitBundleBuy).not.toHaveBeenCalled();
   });

   it('rejects when a key stopped being tradeable after the offer was made', async () => {
      mockPrisma.bundle.findUnique.mockResolvedValue(bundleRow());
      mockPrisma.creatorProfile.findMany.mockResolvedValue([
         tradeableKey('key_a'),
         { ...tradeableKey('key_b'), tradingPaused: true },
      ]);

      await expect(
         purchaseBundle({ bundleId: 'bundle_1', walletAddress: 'GBUYER' })
      ).rejects.toThrow(BundleKeyNotTradeableError);
      expect(mockGateway.submitBundleBuy).not.toHaveBeenCalled();
   });
});

describe('expireDueBundles', () => {
   it('moves only active bundles that are past expiry', async () => {
      mockPrisma.bundle.updateMany.mockResolvedValue({ count: 3 });
      const now = new Date();

      await expect(expireDueBundles(now)).resolves.toBe(3);
      expect(mockPrisma.bundle.updateMany).toHaveBeenCalledWith({
         where: { status: 'active', expiryAt: { lte: now } },
         data: { status: 'expired' },
      });
   });
});
