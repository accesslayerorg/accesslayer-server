import type { KeyBundle } from '@prisma/client';
import { prisma } from '../../utils/prisma.utils';
import { getTransaction } from '../../clients/soroban.client';
import { submitContractCall } from '../contracts/contract.service';
import { resolveCreatorKeyChainRef } from '../keys/creator-keys-contract';
import { getKeyPrice } from '../keys/key-price.service';
import { inspectBundleEnvelope } from './bundle-settlement';
import {
   createBundle,
   expireBundles,
   purchaseBundle,
   reconcileBundles,
} from './bundle.service';

jest.mock('../../utils/prisma.utils', () => ({
   prisma: {
      creatorProfile: { findMany: jest.fn() },
      keyBundle: {
         create: jest.fn(),
         findUnique: jest.fn(),
         findUniqueOrThrow: jest.fn(),
         findMany: jest.fn(),
         updateMany: jest.fn(),
      },
   },
}));
jest.mock('../../config', () => ({
   envConfig: {
      CREATOR_KEYS_CONTRACT_ID: 'contract',
      STELLAR_NETWORK: 'testnet',
   },
}));
jest.mock('../../clients/soroban.client', () => ({
   getTransaction: jest.fn(),
}));
jest.mock('../../middlewares/platform-pause.middleware', () => ({
   assertPlatformNotPaused: jest.fn(),
   assertKeysNotPaused: jest.fn(),
}));
jest.mock('../keys/key-freeze.service', () => ({
   assertPositionNotFrozen: jest.fn(),
}));
jest.mock('../indexer/flash-loan-guard-indexer.service', () => ({
   assertWalletNotSuspended: jest.fn(),
}));
jest.mock('../keys/creator-keys-contract', () => ({
   resolveCreatorKeyChainRef: jest.fn(),
}));
jest.mock('../keys/key-price.service', () => ({ getKeyPrice: jest.fn() }));
jest.mock('../contracts/contract.service', () => ({
   submitContractCall: jest.fn(),
}));
jest.mock('./bundle-settlement', () => ({
   ...jest.requireActual('./bundle-settlement'),
   inspectBundleEnvelope: jest.fn(),
}));

const now = new Date('2026-12-21T09:00:00Z');
const validFrom = new Date(now.getTime() - 60_000);
const validUntil = new Date(now.getTime() + 60_000);
const expiryAt = new Date(now.getTime() + 120_000);
const txHash = 'a'.repeat(64);
const buyer = 'buyer';
const ids = ['first', 'second'];
const mock = prisma.keyBundle as unknown as Record<
   keyof typeof prisma.keyBundle,
   jest.Mock
>;
const rpc = getTransaction as jest.Mock;
const submit = submitContractCall as jest.Mock;

function makeBundle(overrides: Partial<KeyBundle> = {}): KeyBundle {
   return {
      id: 'bundle',
      keyIds: ids,
      creatorWallet: 'creator',
      discountBps: 0,
      expiryAt,
      status: 'active',
      buyerWallet: null,
      txHash: null,
      purchaseValidFrom: null,
      purchaseValidUntil: null,
      purchasedAt: null,
      createdAt: validFrom,
      ...overrides,
   };
}

describe('bundle service settlement and reconciliation', () => {
   let record: KeyBundle;
   beforeEach(() => {
      jest.useFakeTimers({ now });
      jest.resetAllMocks();
      record = makeBundle();
      (prisma.creatorProfile.findMany as jest.Mock).mockResolvedValue(
         ids.map(id => ({
            id,
            status: 'Active',
            tradingPaused: false,
            deprecatedAt: null,
            supplyCap: null,
            user: { stellarWallet: { address: id } },
         }))
      );
      (resolveCreatorKeyChainRef as jest.Mock).mockImplementation(
         async (id: string) => ({ contractId: 'contract', creatorAddress: id })
      );
      (getKeyPrice as jest.Mock).mockResolvedValue({
         buy: { totalCost: '10001' },
      });
      (inspectBundleEnvelope as jest.Mock).mockReturnValue({
         hash: txHash,
         validFrom,
         validUntil,
      });
      mock.create.mockImplementation(async ({ data }) => ({
         ...record,
         ...data,
      }));
      mock.findUnique.mockImplementation(async () => ({ ...record }));
      mock.findUniqueOrThrow.mockImplementation(async () => ({ ...record }));
      mock.findMany.mockImplementation(async () =>
         record.status === 'purchasing' ? [{ ...record }] : []
      );
      mock.updateMany.mockImplementation(async ({ where, data }) => {
         if (
            (where.id && where.id !== record.id) ||
            where.status !== record.status ||
            (where.txHash && where.txHash !== record.txHash) ||
            (where.expiryAt?.lte && record.expiryAt > where.expiryAt.lte) ||
            (where.expiryAt?.gt && record.expiryAt <= where.expiryAt.gt)
         )
            return { count: 0 };
         record = { ...record, ...data };
         return { count: 1 };
      });
      rpc.mockResolvedValue({ status: 'NOT_FOUND' });
      submit.mockResolvedValue({ status: 'CONFIRMED', txHash });
   });

   afterEach(() => jest.useRealTimers());

   test('quotes exact per-leg discounts without asserting settlement support', async () => {
      const result = await createBundle(
         { key_ids: ids, discount_bps: 1000, expiry_at: expiryAt },
         'creator'
      );
      expect(result.items.map(item => item.discounted_price)).toEqual([
         '9001',
         '9001',
      ]);
      expect(result.total).toBe('18002');
      expect(result.discount_supported).toBe(false);
   });
   test('rejects unavailable keys before creating a bundle', async () => {
      (prisma.creatorProfile.findMany as jest.Mock).mockResolvedValue([]);
      await expect(
         createBundle(
            { key_ids: ids, discount_bps: 0, expiry_at: expiryAt },
            'creator'
         )
      ).rejects.toMatchObject({ code: 'BundleKeyUnavailable' });
      expect(mock.create).not.toHaveBeenCalled();
   });
   test('never attempts a discounted on-chain purchase', async () => {
      record.discountBps = 500;
      await expect(
         purchaseBundle(record.id, buyer, 'xdr')
      ).rejects.toMatchObject({ code: 'BundleDiscountUnsupported' });
      expect(submit).not.toHaveBeenCalled();
   });
   test('expired bundle transitions and rejects purchase', async () => {
      record.expiryAt = new Date(now.getTime() - 1);
      await expireBundles();
      expect(record.status).toBe('expired');
      await expect(
         purchaseBundle(record.id, buyer, 'xdr')
      ).rejects.toMatchObject({ code: 'BundleExpired' });
      expect(submit).not.toHaveBeenCalled();
   });
   test('reserves precisely one atomic transaction and marks a confirmed success', async () => {
      expect(await purchaseBundle(record.id, buyer, 'xdr')).toEqual({
         id: record.id,
         status: 'purchased',
         tx_hash: txHash,
      });
      expect(record).toMatchObject({
         status: 'purchased',
         txHash,
         buyerWallet: buyer,
         purchaseValidFrom: validFrom,
         purchaseValidUntil: validUntil,
      });
      expect(submit).toHaveBeenCalledTimes(1);
      expect(submit).toHaveBeenCalledWith(
         { operation: 'buy', submitterWallet: buyer, transactionXdr: 'xdr' },
         {}
      );
   });
   test('rejects a hash already observed on chain', async () => {
      rpc.mockResolvedValue({ status: 'SUCCESS' });
      await expect(
         purchaseBundle(record.id, buyer, 'xdr')
      ).rejects.toMatchObject({ code: 'BundleTransactionUsed' });
      expect(submit).not.toHaveBeenCalled();
   });
   test('maps duplicate reservation to conflict', async () => {
      mock.updateMany
         .mockResolvedValueOnce({ count: 0 })
         .mockRejectedValueOnce(
            Object.assign(new Error('duplicate'), { code: 'P2002' })
         );
      await expect(
         purchaseBundle(record.id, buyer, 'xdr')
      ).rejects.toMatchObject({ code: 'BundleTransactionUsed' });
      expect(submit).not.toHaveBeenCalled();
   });
   test('prevents a second purchaser when two requests race', async () => {
      const results = await Promise.allSettled([
         purchaseBundle(record.id, buyer, 'xdr'),
         purchaseBundle(record.id, buyer, 'xdr'),
      ]);
      expect(results.filter(r => r.status === 'fulfilled')).toHaveLength(1);
      expect(submit).toHaveBeenCalledTimes(1);
   });
   test('confirmed failure releases the reservation without marking a purchase', async () => {
      submit.mockResolvedValue({ status: 'FAILED', txHash });
      rpc.mockResolvedValueOnce({ status: 'NOT_FOUND' }).mockResolvedValueOnce({
         status: 'FAILED',
         txHash,
      });
      await expect(
         purchaseBundle(record.id, buyer, 'xdr')
      ).rejects.toMatchObject({ code: 'BundleSettlementFailed' });
      expect(record).toMatchObject({
         status: 'active',
         txHash: null,
         buyerWallet: null,
         purchaseValidFrom: null,
         purchaseValidUntil: null,
      });
   });
   test('ambiguous transport failure stays reserved until confirmed', async () => {
      submit.mockRejectedValue(new Error('transport timeout'));
      await expect(
         purchaseBundle(record.id, buyer, 'xdr')
      ).resolves.toMatchObject({ status: 'purchasing' });
      await reconcileBundles();
      expect(record.status).toBe('purchasing');
      rpc.mockResolvedValue({ status: 'SUCCESS', txHash });
      await reconcileBundles();
      expect(record.status).toBe('purchased');
   });
   test('missing transaction can reopen after its validity window only with complete retained history', async () => {
      record = makeBundle({
         status: 'purchasing',
         txHash,
         buyerWallet: buyer,
         purchaseValidFrom: validFrom,
         purchaseValidUntil: validUntil,
      });
      const full = {
         status: 'NOT_FOUND',
         txHash,
         oldestLedger: 10,
         latestLedger: 100,
         oldestLedgerCloseTime: String(validFrom.getTime() / 1000 - 1),
         latestLedgerCloseTime: String(validUntil.getTime() / 1000 + 1),
      };
      jest.setSystemTime(new Date(validUntil.getTime() + 10_000));
      rpc.mockResolvedValue({
         ...full,
         oldestLedgerCloseTime: String(now.getTime() / 1000),
      });
      await reconcileBundles();
      expect(record.status).toBe('purchasing');
      rpc.mockResolvedValue(full);
      await reconcileBundles();
      expect(record).toMatchObject({
         status: 'active',
         txHash: null,
         buyerWallet: null,
      });
   });
   test('does not report a different reservation as the original request success', async () => {
      submit.mockImplementation(async () => {
         // Simulate a different buyer acquiring the offer after safe reconciliation.
         record = { ...record, txHash: 'b'.repeat(64), buyerWallet: 'another' };
         return { status: 'FAILED', txHash };
      });
      rpc.mockResolvedValueOnce({ status: 'NOT_FOUND' }).mockResolvedValueOnce({
         status: 'FAILED',
         txHash,
      });
      await expect(
         purchaseBundle(record.id, buyer, 'xdr')
      ).rejects.toMatchObject({ code: 'BundleSettlementFailed' });
      expect(record).toMatchObject({
         txHash: 'b'.repeat(64),
         buyerWallet: 'another',
      });
   });
   test('scans past the first reconciliation page even when older transactions remain unknown', async () => {
      const rows = Array.from({ length: 26 }, (_, i) =>
         makeBundle({
            id: 'pending-' + String(i).padStart(2, '0'),
            status: 'purchasing',
            txHash: String(i).padStart(64, '0'),
         })
      );
      mock.findMany
         .mockResolvedValueOnce(rows.slice(0, 25))
         .mockResolvedValueOnce(rows.slice(25));
      await reconcileBundles();
      expect(rpc).toHaveBeenCalledTimes(26);
      expect(mock.findMany).toHaveBeenNthCalledWith(2, {
         where: { status: 'purchasing', id: { gt: rows[24].id } },
         take: 25,
         orderBy: { id: 'asc' },
      });
   });
   test('later reconciliation expires a failed purchase once the offer has expired', async () => {
      record = makeBundle({
         status: 'purchasing',
         txHash,
         buyerWallet: buyer,
         purchaseValidFrom: validFrom,
         purchaseValidUntil: validUntil,
      });
      jest.setSystemTime(new Date(expiryAt.getTime() + 1));
      rpc.mockResolvedValue({ status: 'FAILED', txHash });
      await reconcileBundles();
      expect(record).toMatchObject({ status: 'expired', txHash: null });
   });
});
