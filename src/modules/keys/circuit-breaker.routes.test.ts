// Route tests: GET /keys/:keyId/circuit-breaker (#987), admin circuit-breaker
// log/reset endpoints (#1532). The service is mocked; the real query schema is
// kept so pagination validation is exercised.

jest.mock('./circuit-breaker.service', () => ({
   getCircuitBreakerState: jest.fn(),
   KeyNotFoundError: class KeyNotFoundError extends Error {},
}));

jest.mock('../../middlewares/admin-guard.middleware', () => ({
   adminGuard: jest.fn((_req, _res, next) => next()),
}));

jest.mock('./price-velocity-breaker.service', () => ({
   getCircuitBreakerLiveStatus: jest.fn(),
   getKeyCircuitBreakerLog: jest.fn(),
   resetPriceVelocityBreaker: jest.fn(),
   verifyResetSignature: jest.fn(),
   BreakerKeyNotFoundError: class BreakerKeyNotFoundError extends Error {},
   BreakerNotTrippedError: class BreakerNotTrippedError extends Error {},
   BreakerAdminPausedError: class BreakerAdminPausedError extends Error {},
   BreakerConcurrentModificationError: class BreakerConcurrentModificationError extends Error {},
   ResetSignatureError: class ResetSignatureError extends Error {
      status: number;
      constructor(message: string, status = 403) {
         super(message);
         this.status = status;
      }
   },
}));

import express from 'express';
import request from 'supertest';
import keysRouter from './keys.routes';
import { adminGuard } from '../../middlewares/admin-guard.middleware';
import {
   getCircuitBreakerState,
   KeyNotFoundError,
} from './circuit-breaker.service';
import {
   BreakerAdminPausedError,
   BreakerConcurrentModificationError,
   BreakerKeyNotFoundError,
   BreakerNotTrippedError,
   getCircuitBreakerLiveStatus,
   getKeyCircuitBreakerLog,
   ResetSignatureError,
   resetPriceVelocityBreaker,
   verifyResetSignature,
} from './price-velocity-breaker.service';

const mockGetCircuitBreakerState = getCircuitBreakerState as jest.Mock;
const mockGetCircuitBreakerLiveStatus = getCircuitBreakerLiveStatus as jest.Mock;
const mockGetKeyCircuitBreakerLog = getKeyCircuitBreakerLog as jest.Mock;
const mockResetPriceVelocityBreaker = resetPriceVelocityBreaker as jest.Mock;
const mockVerifyResetSignature = verifyResetSignature as jest.Mock;
const mockAdminGuard = adminGuard as jest.Mock;

const app = express();
app.use(express.json());
app.use('/api/v1/keys', keysRouter);

const RESET_HEADERS = {
   'x-wallet-address': '0xabc',
   'x-wallet-signature': 'c2ln',
   'x-timestamp': '1700000000000',
};

const activeLiveStatus = {
   keyId: 'key-1',
   status: 'active',
   triggeredAt: null,
   velocityPct: null,
   thresholdPct: 50,
   windowSize: 10,
   tradingPaused: false,
   lastResetAt: null,
   source: null,
   velocity: {
      keyId: 'key-1',
      status: 'active',
      triggeredAt: null,
      velocityPct: null,
      thresholdPct: 50,
      windowSize: 10,
   },
};

beforeEach(() => {
   jest.resetAllMocks();
   mockAdminGuard.mockImplementation((_req, _res, next) => next());
   mockGetCircuitBreakerState.mockResolvedValue({});
   mockGetCircuitBreakerLiveStatus.mockResolvedValue(activeLiveStatus);
});

describe('GET /api/v1/keys/:keyId/circuit-breaker', () => {
   it('returns the circuit breaker state', async () => {
      const state = {
         keyId: 'key-1',
         maxBps: 2500,
         active: true,
         config: {
            maxBps: 2500,
            source: 'contract',
            cachedAt: '2026-09-28T12:00:00.000Z',
         },
         tripCount: 1,
         limit: 50,
         offset: 0,
         trips: [
            {
               id: 'trip-1',
               actualBps: 2600,
               maxBps: 2500,
               ledger: 12,
               txHash: 'tx-1',
               eventIndex: 0,
               occurredAt: '2026-09-28T11:00:00.000Z',
            },
         ],
      };
      mockGetCircuitBreakerState.mockResolvedValue(state);
      mockGetCircuitBreakerLiveStatus.mockResolvedValue({
         ...activeLiveStatus,
         status: 'triggered',
         triggeredAt: '2026-09-28T11:00:00.000Z',
         velocityPct: 26,
         thresholdPct: 25,
         source: 'on_chain',
      });

      const res = await request(app).get('/api/v1/keys/key-1/circuit-breaker');

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.data).toMatchObject({
         keyId: 'key-1',
         maxBps: 2500,
         active: true,
         status: 'triggered',
         triggered_at: '2026-09-28T11:00:00.000Z',
         velocity_pct: 26,
         threshold_pct: 25,
         source: 'on_chain',
      });
      expect(res.body.data.trips).toHaveLength(1);
      expect(mockGetCircuitBreakerState).toHaveBeenCalledWith('key-1', {
         limit: 50,
         offset: 0,
      });
   });

   it('reports velocity-triggered status with velocity trigger metadata', async () => {
      mockGetCircuitBreakerState.mockResolvedValue({
         keyId: 'key-1',
         status: 'active',
         triggered_at: null,
         threshold_pct: 50,
      });
      mockGetCircuitBreakerLiveStatus.mockResolvedValue({
         ...activeLiveStatus,
         status: 'triggered',
         triggeredAt: '2026-12-25T10:00:00.000Z',
         velocityPct: 62.5,
         thresholdPct: 50,
         source: 'velocity',
      });

      const res = await request(app).get('/api/v1/keys/key-1/circuit-breaker');

      expect(res.status).toBe(200);
      expect(res.body.data).toMatchObject({
         status: 'triggered',
         triggered_at: '2026-12-25T10:00:00.000Z',
         velocity_pct: 62.5,
         threshold_pct: 50,
         source: 'velocity',
      });
   });

   it('reports active status after reset while preserving on-chain trip history', async () => {
      mockGetCircuitBreakerState.mockResolvedValue({
         keyId: 'key-1',
         status: 'triggered',
         triggered_at: '2026-09-28T11:00:00.000Z',
         velocity_pct: 26,
         threshold_pct: 25,
         active: true,
         tripCount: 1,
         trips: [{ id: 'trip-1', occurredAt: '2026-09-28T11:00:00.000Z' }],
      });
      mockGetCircuitBreakerLiveStatus.mockResolvedValue({
         ...activeLiveStatus,
         thresholdPct: 25,
         lastResetAt: '2026-12-25T10:05:00.000Z',
      });

      const res = await request(app).get('/api/v1/keys/key-1/circuit-breaker');

      expect(res.status).toBe(200);
      expect(res.body.data).toMatchObject({
         active: false,
         status: 'active',
         triggered_at: null,
         velocity_pct: null,
         threshold_pct: 25,
         lastResetAt: '2026-12-25T10:05:00.000Z',
      });
      expect(mockGetCircuitBreakerLiveStatus).toHaveBeenCalledWith(
         expect.anything(),
         'key-1',
         expect.objectContaining({
            active: true,
            triggeredAt: '2026-09-28T11:00:00.000Z',
            thresholdPct: 25,
         })
      );
      expect(res.body.data.tripCount).toBe(1);
      expect(res.body.data.trips).toHaveLength(1);
   });

   it('reports independent admin pause as triggered', async () => {
      mockGetCircuitBreakerState.mockResolvedValue({
         keyId: 'key-1',
         status: 'active',
         threshold_pct: 25,
      });
      mockGetCircuitBreakerLiveStatus.mockResolvedValue({
         ...activeLiveStatus,
         status: 'triggered',
         triggeredAt: '2026-12-25T09:30:00.000Z',
         tradingPaused: true,
         source: 'admin_pause',
      });

      const res = await request(app).get('/api/v1/keys/key-1/circuit-breaker');

      expect(res.status).toBe(200);
      expect(res.body.data).toMatchObject({
         status: 'triggered',
         triggered_at: '2026-12-25T09:30:00.000Z',
         tradingPaused: true,
         source: 'admin_pause',
      });
   });

   it('defaults to the last 50 trips and passes explicit pagination', async () => {
      mockGetCircuitBreakerState.mockResolvedValue({});

      await request(app).get('/api/v1/keys/key-1/circuit-breaker');
      expect(mockGetCircuitBreakerState).toHaveBeenLastCalledWith('key-1', {
         limit: 50,
         offset: 0,
      });

      await request(app).get(
         '/api/v1/keys/key-1/circuit-breaker?limit=10&offset=20'
      );
      expect(mockGetCircuitBreakerState).toHaveBeenLastCalledWith('key-1', {
         limit: 10,
         offset: 20,
      });
   });

   it('returns 400 for a non-numeric limit', async () => {
      const res = await request(app).get(
         '/api/v1/keys/key-1/circuit-breaker?limit=all'
      );

      expect(res.status).toBe(400);
      expect(res.body.error.code).toBe('VALIDATION_ERROR');
      expect(mockGetCircuitBreakerState).not.toHaveBeenCalled();
   });

   it('returns 400 when limit exceeds the maximum', async () => {
      const res = await request(app).get(
         '/api/v1/keys/key-1/circuit-breaker?limit=500'
      );

      expect(res.status).toBe(400);
      expect(res.body.error.code).toBe('VALIDATION_ERROR');
      expect(mockGetCircuitBreakerState).not.toHaveBeenCalled();
   });

   it('returns 404 for an unknown key', async () => {
      mockGetCircuitBreakerState.mockRejectedValue(
         new KeyNotFoundError('missing')
      );

      const res = await request(app).get(
         '/api/v1/keys/missing/circuit-breaker'
      );

      expect(res.status).toBe(404);
      expect(res.body.error.code).toBe('NOT_FOUND');
   });
});

describe('GET /api/v1/keys/:keyId/circuit-breaker/log', () => {
   it('requires admin authorization', async () => {
      mockAdminGuard.mockImplementationOnce((_req, res) => {
         res.status(401).json({ success: false, error: { code: 'UNAUTHORIZED' } });
      });

      const res = await request(app).get('/api/v1/keys/key-1/circuit-breaker/log');

      expect(res.status).toBe(401);
      expect(mockAdminGuard).toHaveBeenCalled();
      expect(mockGetKeyCircuitBreakerLog).not.toHaveBeenCalled();
   });

   it('rejects authenticated non-admin requests', async () => {
      mockAdminGuard.mockImplementationOnce((_req, res) => {
         res.status(403).json({ success: false, error: { code: 'FORBIDDEN' } });
      });

      const res = await request(app).get('/api/v1/keys/key-1/circuit-breaker/log');

      expect(res.status).toBe(403);
      expect(mockGetKeyCircuitBreakerLog).not.toHaveBeenCalled();
   });

   it('returns the audit log for admins with pagination', async () => {
      const log = {
         keyId: 'key-1',
         limit: 10,
         offset: 5,
         total: 2,
         entries: [],
      };
      mockGetKeyCircuitBreakerLog.mockResolvedValue(log);

      const res = await request(app).get(
         '/api/v1/keys/key-1/circuit-breaker/log?limit=10&offset=5'
      );

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.data).toEqual(log);
      expect(mockGetKeyCircuitBreakerLog).toHaveBeenCalledWith(
         expect.anything(),
         'key-1',
         10,
         5
      );
   });

   it('returns 400 for an invalid limit', async () => {
      const res = await request(app).get(
         '/api/v1/keys/key-1/circuit-breaker/log?limit=all'
      );

      expect(res.status).toBe(400);
      expect(res.body.error.code).toBe('VALIDATION_ERROR');
      expect(mockGetKeyCircuitBreakerLog).not.toHaveBeenCalled();
   });

   it('returns 404 for an unknown key', async () => {
      mockGetKeyCircuitBreakerLog.mockRejectedValue(
         new BreakerKeyNotFoundError('missing')
      );

      const res = await request(app).get(
         '/api/v1/keys/missing/circuit-breaker/log'
      );

      expect(res.status).toBe(404);
      expect(res.body.error.code).toBe('NOT_FOUND');
   });
});

describe('POST /api/v1/keys/:keyId/circuit-breaker/reset', () => {
   it('requires admin authorization and signature headers', async () => {
      const res = await request(app).post('/api/v1/keys/key-1/circuit-breaker/reset');

      expect(res.status).toBe(400);
      expect(res.body.error.code).toBe('BAD_REQUEST');
      expect(mockAdminGuard).toHaveBeenCalled();
      expect(mockVerifyResetSignature).not.toHaveBeenCalled();
      expect(mockResetPriceVelocityBreaker).not.toHaveBeenCalled();
   });

   it('returns 403 for an invalid admin signature', async () => {
      mockVerifyResetSignature.mockImplementation(() => {
         throw new ResetSignatureError('Invalid admin signature', 403);
      });

      const res = await request(app)
         .post('/api/v1/keys/key-1/circuit-breaker/reset')
         .set(RESET_HEADERS);

      expect(res.status).toBe(403);
      expect(res.body.error.code).toBe('FORBIDDEN');
      expect(mockResetPriceVelocityBreaker).not.toHaveBeenCalled();
   });

   it('returns 401 for an expired timestamp', async () => {
      mockVerifyResetSignature.mockImplementation(() => {
         throw new ResetSignatureError('Signature expired', 401);
      });

      const res = await request(app)
         .post('/api/v1/keys/key-1/circuit-breaker/reset')
         .set(RESET_HEADERS);

      expect(res.status).toBe(401);
      expect(res.body.error.code).toBe('UNAUTHORIZED');
      expect(mockResetPriceVelocityBreaker).not.toHaveBeenCalled();
   });

   it('returns 400 for a malformed signature', async () => {
      mockVerifyResetSignature.mockImplementation(() => {
         throw new ResetSignatureError('Malformed timestamp', 400);
      });

      const res = await request(app)
         .post('/api/v1/keys/key-1/circuit-breaker/reset')
         .set(RESET_HEADERS);

      expect(res.status).toBe(400);
      expect(res.body.error.code).toBe('BAD_REQUEST');
      expect(mockResetPriceVelocityBreaker).not.toHaveBeenCalled();
   });

   it('resets the breaker after signature verification', async () => {
      const result = {
         keyId: 'key-1',
         tradingPaused: false,
         resetTripId: 'trip-1',
         resetAt: '2026-12-25T10:05:00.000Z',
      };
      mockResetPriceVelocityBreaker.mockResolvedValue(result);

      const res = await request(app)
         .post('/api/v1/keys/key-1/circuit-breaker/reset')
         .set(RESET_HEADERS);

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.data).toEqual(result);
      expect(mockVerifyResetSignature).toHaveBeenCalledWith({
         keyId: 'key-1',
         adminWallet: RESET_HEADERS['x-wallet-address'],
         signature: RESET_HEADERS['x-wallet-signature'],
         timestamp: RESET_HEADERS['x-timestamp'],
      });
      expect(mockResetPriceVelocityBreaker).toHaveBeenCalledWith(
         expect.anything(),
         'key-1',
         RESET_HEADERS['x-wallet-address'],
         { onChain: expect.objectContaining({ active: false }) }
      );
   });

   it('returns 404 when key is unknown', async () => {
      mockResetPriceVelocityBreaker.mockRejectedValue(
         new BreakerKeyNotFoundError('missing')
      );

      const res = await request(app)
         .post('/api/v1/keys/missing/circuit-breaker/reset')
         .set(RESET_HEADERS);

      expect(res.status).toBe(404);
      expect(res.body.error.code).toBe('NOT_FOUND');
   });

   it('returns 409 when the breaker is not tripped', async () => {
      mockResetPriceVelocityBreaker.mockRejectedValue(
         new BreakerNotTrippedError('key-1')
      );

      const res = await request(app)
         .post('/api/v1/keys/key-1/circuit-breaker/reset')
         .set(RESET_HEADERS);

      expect(res.status).toBe(409);
      expect(res.body.error.code).toBe('CONFLICT');
   });

    it('returns 409 when an admin pause would be lifted', async () => {
      mockResetPriceVelocityBreaker.mockRejectedValue(
         new BreakerAdminPausedError('key-1')
      );

      const res = await request(app)
         .post('/api/v1/keys/key-1/circuit-breaker/reset')
         .set(RESET_HEADERS);

      expect(res.status).toBe(409);
      expect(res.body.error.code).toBe('CONFLICT');
   });

   it('returns 409 when a concurrent reset conflict occurs', async () => {
      mockResetPriceVelocityBreaker.mockRejectedValue(
         new BreakerConcurrentModificationError('key-1')
      );

      const res = await request(app)
         .post('/api/v1/keys/key-1/circuit-breaker/reset')
         .set(RESET_HEADERS);

      expect(res.status).toBe(409);
      expect(res.body.error.code).toBe('CONFLICT');
   });
});
