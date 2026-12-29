jest.mock('../../utils/prisma.utils', () => ({
   prisma: {
      indexedLedger: { findFirst: jest.fn() },
      creatorProfile: { findFirst: jest.fn() },
      stellarWallet: { findUnique: jest.fn() },
      vestingSchedule: {
         findMany: jest.fn(),
         findUnique: jest.fn(),
         create: jest.fn(),
      },
      vestingClaimHistory: { findMany: jest.fn(), create: jest.fn() },
      keyVestingSchedule: { findUnique: jest.fn(), create: jest.fn() },
      keyVestingClaim: { findMany: jest.fn(), create: jest.fn() },
      $transaction: jest.fn(),
   },
}));

jest.mock('../../utils/redis.utils', () => ({
   cacheGetJson: jest.fn().mockResolvedValue(null),
   cacheSetJson: jest.fn().mockResolvedValue(undefined),
   cacheInvalidate: jest.fn().mockResolvedValue(undefined),
}));

jest.mock('./key-vesting-release.client', () => {
   const actual = jest.requireActual('./key-vesting-release.client');
   return {
      ...actual,
      getDefaultVestingReleaseClient: jest.fn(),
   };
});

import express from 'express';
import request from 'supertest';
import keysRouter from '../keys/keys.routes';
import { prisma } from '../../utils/prisma.utils';
import { signWalletAccessToken } from '../../utils/jwt.utils';
import { getDefaultVestingReleaseClient } from './key-vesting-release.client';

const creatorFindFirst = prisma.creatorProfile.findFirst as jest.Mock;
const walletFindUnique = prisma.stellarWallet.findUnique as jest.Mock;
const scheduleFindUnique = prisma.keyVestingSchedule.findUnique as jest.Mock;
const scheduleCreate = prisma.keyVestingSchedule.create as jest.Mock;
const claimFindMany = prisma.keyVestingClaim.findMany as jest.Mock;
const transaction = prisma.$transaction as jest.Mock;
const releaseMock = jest.fn();

const WALLET = 'GAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAWHF';
const OTHER_WALLET = 'GAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAB2X';
const CLIFF = new Date('2026-12-22T00:00:00.000Z');
const CLIFF_MS = CLIFF.getTime();

const app = express();
app.use(express.json());
app.use('/api/v1/keys', keysRouter);

function makeToken(wallet: string) {
   return signWalletAccessToken(wallet, wallet);
}

function fakeDecimal(value: string) {
   return { toString: () => value };
}

function scheduleRecord(overrides: Record<string, unknown> = {}) {
   return {
      id: 'schedule-1',
      keyId: 'key-1',
      wallet: WALLET,
      totalAmount: fakeDecimal('1000'),
      cliffAt: CLIFF,
      durationSeconds: 100,
      ...overrides,
   };
}

function setupTx(claimRows: Array<{ amount: { toString(): string } }> = []) {
   const claims = [...claimRows];
   const tx = {
      $queryRaw: jest.fn().mockResolvedValue([{ id: 'schedule-1' }]),
      keyVestingSchedule: {
         findUnique: jest.fn().mockResolvedValue(scheduleRecord()),
      },
      keyVestingClaim: {
         findMany: jest.fn(async () => [...claims]),
         create: jest.fn(async ({ data }: any) => {
            const row = { id: 'claim-1', amount: data.amount };
            claims.push(row);
            return row;
         }),
      },
   };
   transaction.mockImplementation(async (callback: (client: any) => unknown) =>
      callback(tx)
   );
   return tx;
}

beforeEach(() => {
   jest.clearAllMocks();
   jest.useFakeTimers();
   jest.setSystemTime(CLIFF_MS + 50_000);
   creatorFindFirst.mockResolvedValue({ id: 'key-1', userId: 'user-1' });
   walletFindUnique.mockResolvedValue({ userId: 'user-1' });
   (getDefaultVestingReleaseClient as jest.Mock).mockReturnValue({
      release: releaseMock,
   });
   releaseMock.mockResolvedValue({ txHash: 'tx-hash-1', ledger: 321 });
});

afterEach(() => {
   jest.useRealTimers();
});

describe('POST /api/v1/keys/:keyId/vesting', () => {
   it('creates a vesting schedule for the key creator', async () => {
      scheduleFindUnique.mockResolvedValue(null);
      scheduleCreate.mockResolvedValue(scheduleRecord());

      const res = await request(app)
         .post('/api/v1/keys/key-1/vesting')
         .set('Authorization', `Bearer ${makeToken(WALLET)}`)
         .send({
            wallet: WALLET,
            total_amount: '1000',
            cliff_at: CLIFF.toISOString(),
            duration_seconds: 100,
         });

      expect(res.status).toBe(201);
      expect(res.body.success).toBe(true);
      expect(res.body.data).toMatchObject({
         keyId: 'key-1',
         wallet: WALLET,
         total_amount: '1000',
         vested_amount: '500',
         claimed_amount: '0',
         claimable_now: '500',
         cliff_not_reached: false,
      });
      expect(scheduleCreate).toHaveBeenCalledTimes(1);
   });

   it('rejects missing or invalid request fields', async () => {
      const token = makeToken(WALLET);

      const missing = await request(app)
         .post('/api/v1/keys/key-1/vesting')
         .set('Authorization', `Bearer ${token}`)
         .send({ wallet: WALLET });
      expect(missing.status).toBe(400);

      const badAmount = await request(app)
         .post('/api/v1/keys/key-1/vesting')
         .set('Authorization', `Bearer ${token}`)
         .send({
            wallet: WALLET,
            total_amount: '-5',
            cliff_at: CLIFF.toISOString(),
            duration_seconds: 100,
         });
      expect(badAmount.status).toBe(400);

      const badDuration = await request(app)
         .post('/api/v1/keys/key-1/vesting')
         .set('Authorization', `Bearer ${token}`)
         .send({
            wallet: WALLET,
            total_amount: '1000',
            cliff_at: CLIFF.toISOString(),
            duration_seconds: 0,
         });
      expect(badDuration.status).toBe(400);

      const badTimestamp = await request(app)
         .post('/api/v1/keys/key-1/vesting')
         .set('Authorization', `Bearer ${token}`)
         .send({
            wallet: WALLET,
            total_amount: '1000',
            cliff_at: 'not-a-date',
            duration_seconds: 100,
         });
      expect(badTimestamp.status).toBe(400);
      expect(scheduleCreate).not.toHaveBeenCalled();
   });

   it('rejects invalid wallet addresses', async () => {
      const res = await request(app)
         .post('/api/v1/keys/key-1/vesting')
         .set('Authorization', `Bearer ${makeToken(WALLET)}`)
         .send({
            wallet: 'not-a-wallet',
            total_amount: '1000',
            cliff_at: CLIFF.toISOString(),
            duration_seconds: 100,
         });

      expect(res.status).toBe(400);
      expect(scheduleCreate).not.toHaveBeenCalled();
   });

   it('rejects duplicate schedules with 409', async () => {
      scheduleFindUnique.mockResolvedValue({ id: 'existing' });
      const res = await request(app)
         .post('/api/v1/keys/key-1/vesting')
         .set('Authorization', `Bearer ${makeToken(WALLET)}`)
         .send({
            wallet: WALLET,
            total_amount: '1000',
            cliff_at: CLIFF.toISOString(),
            duration_seconds: 100,
         });
      expect(res.status).toBe(409);
   });

   it('requires authentication', async () => {
      const res = await request(app).post('/api/v1/keys/key-1/vesting').send({
         wallet: WALLET,
         total_amount: '1000',
         cliff_at: CLIFF.toISOString(),
         duration_seconds: 100,
      });
      expect(res.status).toBe(401);
   });
});

describe('GET /api/v1/keys/:keyId/vesting/:wallet', () => {
   it('returns vested, claimed and claimable amounts', async () => {
      scheduleFindUnique.mockResolvedValue(scheduleRecord());
      claimFindMany.mockResolvedValue([
         { amount: fakeDecimal('100') },
         { amount: fakeDecimal('50') },
      ]);

      const res = await request(app)
         .get(`/api/v1/keys/key-1/vesting/${WALLET}`)
         .set('Authorization', `Bearer ${makeToken(WALLET)}`);

      expect(res.status).toBe(200);
      expect(res.body.data).toMatchObject({
         vested_amount: '500',
         claimed_amount: '150',
         claimable_now: '350',
         cliff_not_reached: false,
      });
   });

   it('returns claimable_now zero with cliff_not_reached before the cliff', async () => {
      jest.setSystemTime(CLIFF_MS - 10_000);
      scheduleFindUnique.mockResolvedValue(scheduleRecord());
      claimFindMany.mockResolvedValue([]);

      const res = await request(app)
         .get(`/api/v1/keys/key-1/vesting/${WALLET}`)
         .set('Authorization', `Bearer ${makeToken(WALLET)}`);

      expect(res.status).toBe(200);
      expect(res.body.data).toMatchObject({
         vested_amount: '0',
         claimed_amount: '0',
         claimable_now: '0',
         cliff_not_reached: true,
      });
   });

   it('rejects invalid wallet addresses', async () => {
      const res = await request(app)
         .get('/api/v1/keys/key-1/vesting/not-a-wallet')
         .set('Authorization', `Bearer ${makeToken('not-a-wallet')}`);
      expect(res.status).toBe(400);
   });

   it('rejects requests for another wallet', async () => {
      const res = await request(app)
         .get(`/api/v1/keys/key-1/vesting/${OTHER_WALLET}`)
         .set('Authorization', `Bearer ${makeToken(WALLET)}`);
      expect(res.status).toBe(401);
   });

   it('returns 404 when no schedule exists', async () => {
      scheduleFindUnique.mockResolvedValue(null);
      const res = await request(app)
         .get(`/api/v1/keys/key-1/vesting/${WALLET}`)
         .set('Authorization', `Bearer ${makeToken(WALLET)}`);
      expect(res.status).toBe(404);
   });
});

describe('POST /api/v1/keys/:keyId/vesting/:wallet/claim', () => {
   it('submits the claimable amount on-chain and records the claim', async () => {
      scheduleFindUnique.mockResolvedValue({ id: 'schedule-1' });
      const tx = setupTx([]);

      const res = await request(app)
         .post(`/api/v1/keys/key-1/vesting/${WALLET}/claim`)
         .set('Authorization', `Bearer ${makeToken(WALLET)}`);

      expect(res.status).toBe(200);
      expect(releaseMock).toHaveBeenCalledWith({
         keyId: 'key-1',
         wallet: WALLET,
         amount: 500n,
      });
      expect(tx.keyVestingClaim.create).toHaveBeenCalledTimes(1);
      expect(res.body.data).toMatchObject({
         amount: '500',
         claimed_amount: '500',
         claimable_now: '0',
         tx_hash: 'tx-hash-1',
      });
   });

   it('rejects before the cliff with NothingToClaim', async () => {
      jest.setSystemTime(CLIFF_MS - 1_000);
      scheduleFindUnique.mockResolvedValue({ id: 'schedule-1' });
      setupTx([]);

      const res = await request(app)
         .post(`/api/v1/keys/key-1/vesting/${WALLET}/claim`)
         .set('Authorization', `Bearer ${makeToken(WALLET)}`);

      expect(res.status).toBe(400);
      expect(res.body.error.message).toBe('NothingToClaim');
      expect(releaseMock).not.toHaveBeenCalled();
   });

   it('rejects over-claims with NothingToClaim', async () => {
      scheduleFindUnique.mockResolvedValue({ id: 'schedule-1' });
      setupTx([{ amount: fakeDecimal('500') }]);

      const res = await request(app)
         .post(`/api/v1/keys/key-1/vesting/${WALLET}/claim`)
         .set('Authorization', `Bearer ${makeToken(WALLET)}`);

      expect(res.status).toBe(400);
      expect(res.body.error.message).toBe('NothingToClaim');
      expect(releaseMock).not.toHaveBeenCalled();
   });

   it('returns 503 and records nothing when the on-chain release fails', async () => {
      scheduleFindUnique.mockResolvedValue({ id: 'schedule-1' });
      const tx = setupTx([]);
      releaseMock.mockRejectedValue(new Error('on-chain rejection'));

      const res = await request(app)
         .post(`/api/v1/keys/key-1/vesting/${WALLET}/claim`)
         .set('Authorization', `Bearer ${makeToken(WALLET)}`);

      expect(res.status).toBe(503);
      expect(tx.keyVestingClaim.create).not.toHaveBeenCalled();
   });

   it('rejects unauthorized wallet ownership', async () => {
      const res = await request(app)
         .post(`/api/v1/keys/key-1/vesting/${OTHER_WALLET}/claim`)
         .set('Authorization', `Bearer ${makeToken(WALLET)}`);

      expect(res.status).toBe(401);
      expect(releaseMock).not.toHaveBeenCalled();
   });

   it('returns 404 when no schedule exists', async () => {
      scheduleFindUnique.mockResolvedValue(null);
      const res = await request(app)
         .post(`/api/v1/keys/key-1/vesting/${WALLET}/claim`)
         .set('Authorization', `Bearer ${makeToken(WALLET)}`);

      expect(res.status).toBe(404);
      expect(releaseMock).not.toHaveBeenCalled();
   });
});
