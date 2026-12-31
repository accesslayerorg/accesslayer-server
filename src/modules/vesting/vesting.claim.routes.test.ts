jest.mock('../../utils/prisma.utils', () => ({
  prisma: {
    $transaction: jest.fn(),
  },
}));

jest.mock('../../utils/redis.utils', () => ({
  cacheGetJson: jest.fn().mockResolvedValue(null),
  cacheSetJson: jest.fn().mockResolvedValue(undefined),
  cacheInvalidate: jest.fn().mockResolvedValue(undefined),
}));

jest.mock('../../middlewares/jwt-auth.middleware', () => {
  const actual = jest.requireActual('../../middlewares/jwt-auth.middleware');
  return {
    ...actual,
    requireJwtAuth: (req: any, _res: any, next: any) => {
      req.user = { wallet: req.headers['x-wallet'] || 'GWALLET' };
      next();
    },
  };
});

import express from 'express';
import request from 'supertest';
import vestingRouter from './vesting.routes';
import { prisma } from '../../utils/prisma.utils';
import { cacheInvalidate } from '../../utils/redis.utils';

const mockTransaction = prisma.$transaction as jest.Mock;
const mockInvalidate = cacheInvalidate as jest.Mock;

function makeApp() {
  const app = express();
  app.use(express.json());
  app.use('/api/v1/vesting', vestingRouter);
  return app;
}

describe('POST /api/v1/vesting/:keyId/claim', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('prevents double-claim when two requests race', async () => {
    const state = {
      schedule: {
        id: 'v1',
        keyId: 'key-1',
        wallet: 'GWALLET',
        totalKeys: { toString: () => '100' },
        claimedKeys: { toString: () => '0' },
        startLedger: 0,
        endLedger: 100,
      },
      history: [] as any[],
    };

    let reads = 0;
    let releaseReads: () => void = () => {};
    const readsDone = new Promise<void>(resolve => {
      releaseReads = resolve;
    });

    mockTransaction.mockImplementation(async (cb: any) => {
      const tx = {
        vestingSchedule: {
          findUnique: jest.fn().mockImplementation(async () => {
            const claimedAtRead = state.schedule.claimedKeys.toString();
            const totalAtRead = state.schedule.totalKeys.toString();
            const snapshot = {
              ...state.schedule,
              claimedKeys: { toString: () => claimedAtRead },
              totalKeys: { toString: () => totalAtRead },
            };
            reads += 1;
            if (reads === 2) releaseReads();
            else await readsDone;
            return snapshot;
          }),
          updateMany: jest.fn().mockImplementation(async ({ where, data }: any) => {
            if (state.schedule.claimedKeys.toString() !== where.claimedKeys.toString()) {
              return { count: 0 };
            }
            state.schedule.claimedKeys = { toString: () => data.claimedKeys };
            return { count: 1 };
          }),
        },
        indexedLedger: { findFirst: jest.fn().mockResolvedValue({ ledger: 100 }) },
        vestingClaimHistory: {
          create: jest.fn().mockImplementation(async ({ data }: any) => {
            state.history.push(data);
            return data;
          }),
        },
        activity: { create: jest.fn().mockResolvedValue({}) },
      };
      return cb(tx);
    });

    const app = makeApp();
    const [r1, r2] = await Promise.all([
      request(app).post('/api/v1/vesting/key-1/claim').set('x-wallet', 'GWALLET'),
      request(app).post('/api/v1/vesting/key-1/claim').set('x-wallet', 'GWALLET'),
    ]);

    const statuses = [r1.status, r2.status].sort();
    expect(statuses).toEqual([200, 409]);

    const ok = r1.status === 200 ? r1 : r2;
    const conflict = r1.status === 409 ? r1 : r2;
    expect(ok.body.data).toEqual({ claimed: '100', claimableAmount: '0' });
    expect(conflict.body.error.code).toBe('CONFLICT');

    expect(state.history).toHaveLength(1);
    expect(state.history[0].claimedAmount).toBe('100');
    expect(state.schedule.claimedKeys.toString()).toBe('100');
    expect(mockInvalidate).toHaveBeenCalledTimes(1);
    expect(mockInvalidate).toHaveBeenCalledWith(
      'key:vesting:key-1',
      'key:vesting:key-1:history',
      'vesting:wallet:GWALLET:*'
    );
  });

  it('returns 400 when nothing is claimable', async () => {
    mockTransaction.mockImplementation(async (cb: any) =>
      cb({
        vestingSchedule: {
          findUnique: jest.fn().mockResolvedValue({
            id: 'v1',
            keyId: 'key-1',
            wallet: 'GWALLET',
            totalKeys: { toString: () => '100' },
            claimedKeys: { toString: () => '100' },
            startLedger: 0,
            endLedger: 100,
          }),
        },
        indexedLedger: { findFirst: jest.fn().mockResolvedValue({ ledger: 100 }) },
      })
    );

    const app = makeApp();
    const res = await request(app)
      .post('/api/v1/vesting/key-1/claim')
      .set('x-wallet', 'GWALLET');
    expect(res.status).toBe(400);
    expect(res.body.error.message).toBe('NothingToClaim');
    expect(mockInvalidate).not.toHaveBeenCalled();
  });
});
