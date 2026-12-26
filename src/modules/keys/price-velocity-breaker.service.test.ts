// src/modules/keys/price-velocity-breaker.service.test.ts
// Unit tests for the key price velocity circuit breaker (#1195).

jest.mock('../../utils/audit.utils', () => ({
   emitAuditEvent: jest.fn(async () => undefined),
}));

jest.mock('../../utils/logger.utils', () => ({
   logger: {
      info: jest.fn(),
      warn: jest.fn(),
      error: jest.fn(),
      debug: jest.fn(),
   },
}));

import { Keypair } from '@stellar/stellar-base';
import { envConfig } from '../../config';
import { emitAuditEvent } from '../../utils/audit.utils';
import { logger } from '../../utils/logger.utils';
import {
   CIRCUIT_BREAKER_TRIGGERED_EVENT,
   CIRCUIT_BREAKER_WEBHOOK_TIMEOUT_MS,
   BreakerAdminPausedError,
   BreakerConcurrentModificationError,
   BreakerKeyNotFoundError,
   BreakerNotTrippedError,
   ResetSignatureError,
   buildResetCanonicalMessage,
   checkPriceVelocityAfterTrade,
   computePriceVelocity,
   evaluatePriceVelocity,
   getCircuitBreakerLiveStatus,
   getKeyCircuitBreakerLog,
   getPriceVelocityBreakerStatus,
   getPriceVelocityConfig,
   onCircuitBreakerReset,
   onCircuitBreakerTriggered,
   resetPriceVelocityBreaker,
   verifyResetSignature,
} from './price-velocity-breaker.service';

const config = { thresholdPct: 20, windowSize: 3 };
const trade = { creatorId: 'key-1', txHash: 'tx-9', ledger: 900 };
const TRIP_TRIGGERED_AT = new Date('2026-11-21T08:00:00.000Z');

function makeDb(
   pricesNewestFirst: string[],
   openTrip: { id: string; triggeredAt?: Date } | null = null
) {
   const db: any = {
      $transaction: jest.fn(async (fn: any) => fn(db)),
      trade: {
         findMany: jest.fn(async ({ take }: { take: number }) =>
            pricesNewestFirst.slice(0, take).map(price => ({ price }))
         ),
      },
      creatorProfile: {
         findUnique: jest.fn(async () => ({ id: 'key-1' })),
         findFirst: jest.fn(async () => ({
            id: 'key-1',
            tradingPaused: openTrip !== null,
         })),
         update: jest.fn(async () => ({})),
         updateMany: jest.fn(async () => ({ count: 1 })),
      },
      priceVelocityBreakerTrip: {
         findFirst: jest.fn(async () =>
            openTrip ? { triggeredAt: TRIP_TRIGGERED_AT, ...openTrip } : null
         ),
         create: jest.fn(async () => ({ id: 'trip-1' })),
         updateMany: jest.fn(async () => ({ count: 1 })),
      },
      auditEvent: {
         findFirst: jest.fn(async () => null),
      },
      auditLog: {
         findFirst: jest.fn(async () => null),
      },
      keyCircuitBreakerLog: {
         create: jest.fn(async () => ({ id: 'log-1' })),
         count: jest.fn(async () => 0),
         findFirst: jest.fn(async () => null),
         findMany: jest.fn(async () => []),
      },
   };
   return db;
}

const originalFetch = global.fetch;
const originalWebhookUrl =
   envConfig.CIRCUIT_BREAKER_ALERT_WEBHOOK_URL as string | undefined;

beforeEach(() => {
   jest.clearAllMocks();
   (envConfig as { CIRCUIT_BREAKER_ALERT_WEBHOOK_URL?: string }).CIRCUIT_BREAKER_ALERT_WEBHOOK_URL =
      undefined;
   global.fetch = jest.fn(async () => ({ ok: true, status: 200 })) as never;
});

afterEach(() => {
   global.fetch = originalFetch;
   (envConfig as { CIRCUIT_BREAKER_ALERT_WEBHOOK_URL?: string }).CIRCUIT_BREAKER_ALERT_WEBHOOK_URL =
      originalWebhookUrl;
});

describe('computePriceVelocity', () => {
   it('follows (current - past) / past * 100', () => {
      expect(computePriceVelocity(150, 100)).toBe(50);
      expect(computePriceVelocity(75, 100)).toBe(-25);
      expect(computePriceVelocity(100, 100)).toBe(0);
   });

   it('has no velocity from a zero, negative or non-numeric reference', () => {
      expect(computePriceVelocity(10, 0)).toBeNull();
      expect(computePriceVelocity(10, -5)).toBeNull();
      expect(computePriceVelocity(Number('abc'), 10)).toBeNull();
   });
});

describe('evaluatePriceVelocity', () => {
   it('measures against the price exactly window_size trades ago', () => {
      // newest first: current 130, then 1, 2, 3 trades ago (100).
      const r = evaluatePriceVelocity(
         ['130', '125', '110', '100', '50'],
         config
      );
      expect(r.referencePrice).toBe('100');
      expect(r.velocityPct).toBe(30);
      expect(r.triggered).toBe(true);
   });

   it('respects a different configured window size', () => {
      const r = evaluatePriceVelocity(['130', '125', '110', '100'], {
         thresholdPct: 20,
         windowSize: 1,
      });
      expect(r.referencePrice).toBe('125');
      expect(r.velocityPct).toBeCloseTo(4);
      expect(r.triggered).toBe(false);
   });

   it('triggers on a crash as well as a spike', () => {
      const r = evaluatePriceVelocity(['70', '90', '95', '100'], config);
      expect(r.velocityPct).toBe(-30);
      expect(r.triggered).toBe(true);
   });

   it('does not trigger at exactly the threshold or below it', () => {
      expect(
         evaluatePriceVelocity(['120', '1', '1', '100'], config).triggered
      ).toBe(false);
      expect(
         evaluatePriceVelocity(['80', '1', '1', '100'], config).triggered
      ).toBe(false);
      expect(
         evaluatePriceVelocity(['119', '1', '1', '100'], config).triggered
      ).toBe(false);
   });

   it('does not trigger before window_size + 1 trades exist', () => {
      const r = evaluatePriceVelocity(['500', '100', '100'], config);
      expect(r.velocityPct).toBeNull();
      expect(r.triggered).toBe(false);
   });
});

describe('checkPriceVelocityAfterTrade', () => {
   it('pauses the key, records the trip and emits circuit_breaker_triggered', async () => {
      const db = makeDb(['150', '120', '110', '100']);
      const events: unknown[] = [];
      const off = onCircuitBreakerTriggered(e => events.push(e));
      const now = new Date('2026-11-21T09:00:00.000Z');

      const r = await checkPriceVelocityAfterTrade(db, trade, config, now);
      off();

      expect(r.triggered).toBe(true);
      expect(db.trade.findMany).toHaveBeenCalledWith(
         expect.objectContaining({ where: { creatorId: 'key-1' }, take: 4 })
      );
      expect(db.creatorProfile.update).toHaveBeenCalledWith({
         where: { id: 'key-1' },
         data: { tradingPaused: true },
      });
      expect(db.priceVelocityBreakerTrip.create).toHaveBeenCalledWith({
         data: expect.objectContaining({
            keyId: 'key-1',
            velocityPct: '50.000000',
            thresholdPct: '20.000000',
            windowSize: 3,
            currentPrice: '150',
            referencePrice: '100',
            tradeTxHash: 'tx-9',
            tradeLedger: 900,
            status: 'tripped',
         }),
      });
      expect(events).toEqual([
         {
            type: CIRCUIT_BREAKER_TRIGGERED_EVENT,
            keyId: 'key-1',
            velocityPct: 50,
            thresholdPct: 20,
            windowSize: 3,
            currentPrice: '150',
            referencePrice: '100',
            tradeTxHash: 'tx-9',
            tradeLedger: 900,
            triggeredAt: '2026-11-21T09:00:00.000Z',
            source: 'velocity',
         },
      ]);
      expect(emitAuditEvent).toHaveBeenCalledWith(
         expect.objectContaining({
            action: 'circuit_breaker_triggered',
            targetId: 'key-1',
            metadata: expect.objectContaining({
               velocityPct: 50,
               thresholdPct: 20,
            }),
         })
      );
   });

   it('pauses on a crash too', async () => {
      const db = makeDb(['60', '90', '95', '100']);
      const r = await checkPriceVelocityAfterTrade(db, trade, config);
      expect(r.velocityPct).toBe(-40);
      expect(db.creatorProfile.update).toHaveBeenCalledWith({
         where: { id: 'key-1' },
         data: { tradingPaused: true },
      });
   });

   it('leaves a key alone when velocity is within the threshold', async () => {
      const db = makeDb(['105', '102', '101', '100']);
      await checkPriceVelocityAfterTrade(db, trade, config);
      expect(db.creatorProfile.update).not.toHaveBeenCalled();
      expect(db.priceVelocityBreakerTrip.create).not.toHaveBeenCalled();
   });

   it('records one trip, not one per trade, while the breaker is tripped', async () => {
      const db = makeDb(['200', '150', '110', '100'], { id: 'trip-0' });
      await checkPriceVelocityAfterTrade(db, trade, config);
      expect(db.priceVelocityBreakerTrip.create).not.toHaveBeenCalled();
      expect(db.creatorProfile.update).not.toHaveBeenCalled();
   });

   it('posts the circuit_breaker_triggered webhook with a bounded timeout', async () => {
      (envConfig as { CIRCUIT_BREAKER_ALERT_WEBHOOK_URL?: string }).CIRCUIT_BREAKER_ALERT_WEBHOOK_URL =
         'https://admin.example.com/hooks/circuit-breaker';
      const fetchMock = global.fetch as jest.Mock;
      const db = makeDb(['150', '120', '110', '100']);
      const now = new Date('2026-11-21T09:00:00.000Z');

      await checkPriceVelocityAfterTrade(db, trade, config, now);

      expect(fetchMock).toHaveBeenCalledTimes(1);
      const [url, init] = fetchMock.mock.calls[0];
      expect(url).toBe('https://admin.example.com/hooks/circuit-breaker');
      expect(init.method).toBe('POST');
      expect(init.signal).toBeInstanceOf(AbortSignal);
      expect(CIRCUIT_BREAKER_WEBHOOK_TIMEOUT_MS).toBeGreaterThan(0);
      expect(JSON.parse(init.body)).toEqual(
         expect.objectContaining({
            type: CIRCUIT_BREAKER_TRIGGERED_EVENT,
            keyId: 'key-1',
            velocityPct: 50,
            thresholdPct: 20,
         })
      );
   });

   it('logs webhook failures and timeouts without throwing or blocking the trip', async () => {
      (envConfig as { CIRCUIT_BREAKER_ALERT_WEBHOOK_URL?: string }).CIRCUIT_BREAKER_ALERT_WEBHOOK_URL =
         'https://admin.example.com/hooks/circuit-breaker';
      (global.fetch as jest.Mock).mockRejectedValueOnce(
         new DOMException('The operation was aborted due to timeout', 'TimeoutError')
      );
      const db = makeDb(['150', '120', '110', '100']);

      const r = await checkPriceVelocityAfterTrade(db, trade, config);

      expect(r.triggered).toBe(true);
      expect(logger.error).toHaveBeenCalledWith(
         expect.objectContaining({ keyId: 'key-1' }),
         expect.stringContaining('circuit breaker webhook')
      );
   });

    it('logs a non-2xx webhook response without throwing', async () => {
      (envConfig as { CIRCUIT_BREAKER_ALERT_WEBHOOK_URL?: string }).CIRCUIT_BREAKER_ALERT_WEBHOOK_URL =
         'https://admin.example.com/hooks/circuit-breaker';
      (global.fetch as jest.Mock).mockResolvedValueOnce({ ok: false, status: 503 });
      const db = makeDb(['150', '120', '110', '100']);

      await expect(checkPriceVelocityAfterTrade(db, trade, config)).resolves.toMatchObject({
         triggered: true,
      });
      expect(logger.warn).toHaveBeenCalled();
   });

   it('propagates an audit log failure without emitting the trigger event or webhook', async () => {
      (envConfig as { CIRCUIT_BREAKER_ALERT_WEBHOOK_URL?: string }).CIRCUIT_BREAKER_ALERT_WEBHOOK_URL =
         'https://admin.example.com/hooks/circuit-breaker';
      const db = makeDb(['150', '120', '110', '100']);
      db.keyCircuitBreakerLog.create.mockRejectedValueOnce(new Error('audit down'));

      await expect(
         checkPriceVelocityAfterTrade(db, trade, config)
      ).rejects.toThrow('audit down');
      expect(emitAuditEvent).not.toHaveBeenCalled();
      expect(global.fetch).not.toHaveBeenCalled();
   });
});

describe('getPriceVelocityBreakerStatus', () => {
   it('returns current config without leaking stale reset trip metadata', async () => {
      const db = makeDb([]);
      db.priceVelocityBreakerTrip.findFirst.mockResolvedValueOnce(null);
      const currentConfig = getPriceVelocityConfig();

      await expect(getPriceVelocityBreakerStatus(db, 'key-1')).resolves.toEqual({
         keyId: 'key-1',
         status: 'active',
         triggeredAt: null,
         velocityPct: null,
         thresholdPct: currentConfig.thresholdPct,
         windowSize: currentConfig.windowSize,
      });
   });

   it('returns open trip metadata when the velocity breaker is triggered', async () => {
      const db = makeDb([], { id: 'trip-1', triggeredAt: TRIP_TRIGGERED_AT });
      db.priceVelocityBreakerTrip.findFirst.mockResolvedValueOnce({
         id: 'trip-1',
         velocityPct: '62.500000',
         thresholdPct: '50.000000',
         windowSize: 10,
         triggeredAt: TRIP_TRIGGERED_AT,
      });

      await expect(getPriceVelocityBreakerStatus(db, 'key-1')).resolves.toEqual({
         keyId: 'key-1',
         status: 'triggered',
         triggeredAt: TRIP_TRIGGERED_AT.toISOString(),
         velocityPct: 62.5,
         thresholdPct: 50,
         windowSize: 10,
      });
   });
});

describe('verifyResetSignature', () => {
   const admin = Keypair.random();
   const outsider = Keypair.random();
   const now = 1_763_715_600_000;
   const timestamp = String(now - 1000);
   const sign = (kp: Keypair, keyId = 'key-1', ts = timestamp) =>
      kp.sign(buildResetCanonicalMessage(keyId, ts)).toString('base64');
   const base = {
      keyId: 'key-1',
      adminWallet: admin.publicKey(),
      timestamp,
      now,
      adminWallets: [admin.publicKey()],
   };

   it('accepts a fresh signature from a configured admin wallet', () => {
      expect(() =>
         verifyResetSignature({ ...base, signature: sign(admin) })
      ).not.toThrow();
   });

   it('rejects a signer that is not an admin wallet', () => {
      expect(() =>
         verifyResetSignature({
            ...base,
            adminWallet: outsider.publicKey(),
            signature: sign(outsider),
         })
      ).toThrow(ResetSignatureError);
   });

   it('fails closed when no admin wallets are configured', () => {
      expect(() =>
         verifyResetSignature({
            ...base,
            signature: sign(admin),
            adminWallets: [],
         })
      ).toThrow('No admin signer wallets are configured');
   });

   it('rejects a signature made for another key', () => {
      expect(() =>
         verifyResetSignature({ ...base, signature: sign(admin, 'key-2') })
      ).toThrow('Invalid admin signature');
   });

   it('rejects a wrong-key signature claimed by an admin address', () => {
      expect(() =>
         verifyResetSignature({ ...base, signature: sign(outsider) })
      ).toThrow('Invalid admin signature');
   });

   it('rejects an expired timestamp with 401 and a malformed signature with 400', () => {
      const old = String(now - 6 * 60 * 1000);
      try {
         verifyResetSignature({
            ...base,
            timestamp: old,
            signature: sign(admin, 'key-1', old),
         });
         throw new Error('expected rejection');
      } catch (e) {
         expect((e as ResetSignatureError).status).toBe(401);
      }
      try {
         verifyResetSignature({ ...base, signature: 'c2hvcnQ=' });
         throw new Error('expected rejection');
      } catch (e) {
         expect((e as ResetSignatureError).status).toBe(400);
      }
   });
});

describe('getKeyCircuitBreakerLog', () => {
   it('returns entries in trigger/reset order and canonicalizes the key id', async () => {
      const db = makeDb([]);
      db.creatorProfile.findFirst.mockResolvedValueOnce({
         id: 'key-1',
         tradingPaused: false,
      });
      db.keyCircuitBreakerLog.count.mockResolvedValueOnce(2);
      db.keyCircuitBreakerLog.findMany.mockResolvedValueOnce([
         {
            id: 'log-2',
            keyId: 'key-1',
            action: 'reset',
            velocityPct: null,
            thresholdPct: null,
            actorWallet: 'GADMIN',
            metadata: { tripId: 'trip-1' },
            createdAt: new Date('2026-11-21T10:00:00.000Z'),
         },
         {
            id: 'log-1',
            keyId: 'key-1',
            action: 'triggered',
            velocityPct: '50.000000',
            thresholdPct: '20.000000',
            actorWallet: null,
            metadata: { source: 'velocity' },
            createdAt: new Date('2026-11-21T09:00:00.000Z'),
         },
      ]);

      await expect(getKeyCircuitBreakerLog(db, 'my-handle', 10, 0)).resolves.toEqual({
         keyId: 'key-1',
         total: 2,
         limit: 10,
         offset: 0,
         entries: [
            {
               id: 'log-2',
               keyId: 'key-1',
               action: 'reset',
               velocityPct: null,
               thresholdPct: null,
               actorWallet: 'GADMIN',
               metadata: { tripId: 'trip-1' },
               createdAt: '2026-11-21T10:00:00.000Z',
            },
            {
               id: 'log-1',
               keyId: 'key-1',
               action: 'triggered',
               velocityPct: 50,
               thresholdPct: 20,
               actorWallet: null,
               metadata: { source: 'velocity' },
               createdAt: '2026-11-21T09:00:00.000Z',
            },
         ],
      });
      expect(db.creatorProfile.findFirst).toHaveBeenCalledWith({
         where: { OR: [{ id: 'my-handle' }, { handle: 'my-handle' }] },
         select: { id: true, tradingPaused: true },
      });
      expect(db.keyCircuitBreakerLog.findMany).toHaveBeenCalledWith(
         expect.objectContaining({
            where: { keyId: 'key-1' },
            orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
         })
      );
   });
});

describe('getCircuitBreakerLiveStatus', () => {
   const resetAt = new Date('2026-11-21T10:00:00.000Z');

   it('reports active after reset even when on-chain trip history still shows triggered', async () => {
      const db = makeDb([]);
      db.keyCircuitBreakerLog.findFirst.mockResolvedValueOnce({
         createdAt: resetAt,
      });

      await expect(
         getCircuitBreakerLiveStatus(db, 'key-1', {
            active: true,
            triggeredAt: '2026-11-21T09:00:00.000Z',
            velocityPct: 35,
            thresholdPct: 30,
         })
      ).resolves.toMatchObject({
         status: 'active',
         triggeredAt: null,
         velocityPct: null,
         lastResetAt: resetAt.toISOString(),
         source: null,
      });
   });

   it('reports an on-chain trigger newer than the last reset', async () => {
      const db = makeDb([]);
      db.keyCircuitBreakerLog.findFirst.mockResolvedValueOnce({
         createdAt: resetAt,
      });

      await expect(
         getCircuitBreakerLiveStatus(db, 'key-1', {
            active: true,
            triggeredAt: '2026-11-21T11:00:00.000Z',
            velocityPct: 42,
            thresholdPct: 30,
         })
      ).resolves.toMatchObject({
         status: 'triggered',
         triggeredAt: '2026-11-21T11:00:00.000Z',
         velocityPct: 42,
         thresholdPct: 30,
         source: 'on_chain',
      });
   });

   it('reports an independent admin pause through AuditLog and preserves it', async () => {
      const db = makeDb([]);
      db.creatorProfile.findFirst.mockResolvedValueOnce({
         id: 'key-1',
         tradingPaused: true,
      });
      db.auditLog.findFirst.mockResolvedValueOnce({
         actionType: 'TRADING_PAUSE_APPROVED',
         createdAt: new Date('2026-11-21T09:30:00.000Z'),
      });

      await expect(
         getCircuitBreakerLiveStatus(db, 'key-1')
      ).resolves.toMatchObject({
         status: 'triggered',
         tradingPaused: true,
         source: 'admin_pause',
         triggeredAt: '2026-11-21T09:30:00.000Z',
      });
   });

   it('reports active when an admin pause was explicitly resumed', async () => {
      const db = makeDb([]);
      db.creatorProfile.findFirst.mockResolvedValueOnce({
         id: 'key-1',
         tradingPaused: false,
      });
      db.auditEvent.findFirst.mockResolvedValueOnce({
         action: 'resume_creator_trading',
         createdAt: new Date('2026-11-21T09:45:00.000Z'),
      });

      await expect(
         getCircuitBreakerLiveStatus(db, 'key-1')
      ).resolves.toMatchObject({ status: 'active', source: null });
   });
});

describe('resetPriceVelocityBreaker', () => {
   it('closes the trip, restores trading and writes a reset audit entry atomically', async () => {
      const db = makeDb([], { id: 'trip-1' });
      const events: unknown[] = [];
      const off = onCircuitBreakerReset(e => events.push(e));
      const now = new Date('2026-11-21T10:00:00.000Z');

      const r = await resetPriceVelocityBreaker(db, 'key-1', 'GADMIN', {
         now,
      });
      off();

      expect(r).toEqual({
         keyId: 'key-1',
         tradingPaused: false,
         resetTripId: 'trip-1',
         resetAt: '2026-11-21T10:00:00.000Z',
      });
      expect(db.$transaction).toHaveBeenCalledWith(
         expect.any(Function),
         { isolationLevel: 'Serializable' }
      );
      expect(db.priceVelocityBreakerTrip.updateMany).toHaveBeenCalledWith({
         where: { keyId: 'key-1', status: 'tripped' },
         data: { status: 'reset', resetByWallet: 'GADMIN', resetAt: now },
      });
      expect(db.creatorProfile.updateMany).toHaveBeenCalledWith({
         where: { id: 'key-1', tradingPaused: true },
         data: { tradingPaused: false },
      });
      expect(db.keyCircuitBreakerLog.create).toHaveBeenCalledWith({
         data: expect.objectContaining({
            keyId: 'key-1',
            action: 'reset',
            actorWallet: 'GADMIN',
            metadata: expect.objectContaining({
               tripId: 'trip-1',
               resetAt: '2026-11-21T10:00:00.000Z',
            }),
         }),
      });
      expect(events).toHaveLength(1);
   });

   it('canonicalizes a handle and binds it in the audit log', async () => {
      const db = makeDb([], { id: 'trip-1' });
      db.creatorProfile.findFirst.mockImplementation(async ({ where }) =>
         String(where.OR[0].id) === 'my-handle'
            ? { id: 'key-1', tradingPaused: true }
            : null
      );

      await expect(
         resetPriceVelocityBreaker(db, 'my-handle', 'GADMIN')
      ).resolves.toMatchObject({ keyId: 'key-1' });
      expect(db.keyCircuitBreakerLog.create).toHaveBeenCalledWith({
         data: expect.objectContaining({
            keyId: 'key-1',
            metadata: expect.objectContaining({ requestedKeyId: 'my-handle' }),
         }),
      });
   });

   it('refuses when the breaker is not tripped, leaving the pause alone', async () => {
      const db = makeDb([], null);
      await expect(
         resetPriceVelocityBreaker(db, 'key-1', 'GADMIN')
      ).rejects.toBeInstanceOf(BreakerNotTrippedError);
      expect(db.creatorProfile.updateMany).not.toHaveBeenCalled();
   });

   it('404s an unknown key', async () => {
      const db = makeDb([], { id: 'trip-1' });
      db.creatorProfile.findFirst.mockResolvedValueOnce(null as never);
      await expect(
         resetPriceVelocityBreaker(db, 'nope', 'GADMIN')
      ).rejects.toBeInstanceOf(BreakerKeyNotFoundError);
   });

   it('checks admin pause actions in both AuditEvent and AuditLog', async () => {
      const db = makeDb([], { id: 'trip-1' });
      await resetPriceVelocityBreaker(db, 'key-1', 'GADMIN');

      expect(db.auditEvent.findFirst).toHaveBeenCalledWith(
         expect.objectContaining({
            where: expect.objectContaining({
               targetId: 'key-1',
               action: {
                  in: expect.arrayContaining([
                     'pause_creator_trading',
                     'key_trading_paused',
                     'resume_creator_trading',
                     'key_trading_resumed',
                  ]),
               },
            }),
         })
      );
      expect(db.auditLog.findFirst).toHaveBeenCalledWith(
         expect.objectContaining({
            where: expect.objectContaining({
               targetId: 'key-1',
               actionType: {
                  in: expect.arrayContaining([
                     'key_trading_paused',
                     'TRADING_PAUSE_APPROVED',
                     'key_trading_resumed',
                  ]),
               },
            }),
         })
      );
   });

   it('refuses to lift an administrative pause recorded in AuditLog', async () => {
      const db = makeDb([], { id: 'trip-1' });
      db.auditLog.findFirst.mockResolvedValueOnce({
         actionType: 'TRADING_PAUSE_APPROVED',
         createdAt: new Date('2026-11-21T09:30:00.000Z'),
      });

      await expect(
         resetPriceVelocityBreaker(db, 'key-1', 'GADMIN')
      ).rejects.toBeInstanceOf(BreakerAdminPausedError);
      expect(db.priceVelocityBreakerTrip.updateMany).not.toHaveBeenCalled();
      expect(db.creatorProfile.updateMany).not.toHaveBeenCalled();
      expect(db.keyCircuitBreakerLog.create).not.toHaveBeenCalled();
   });

   it('refuses to lift an administrative pause that preceded the trip', async () => {
      const db = makeDb([], { id: 'trip-1' });
      db.auditEvent.findFirst.mockResolvedValueOnce({
         action: 'pause_creator_trading',
         createdAt: new Date('2026-11-20T08:00:00.000Z'),
      });

      await expect(
         resetPriceVelocityBreaker(db, 'key-1', 'GADMIN')
      ).rejects.toBeInstanceOf(BreakerAdminPausedError);
   });

   it('permits a reset after the admin explicitly resumed trading', async () => {
      const db = makeDb([], { id: 'trip-1' });
      db.auditEvent.findFirst.mockResolvedValueOnce({
         action: 'resume_creator_trading',
         createdAt: new Date('2026-11-21T09:45:00.000Z'),
      });

      await expect(
         resetPriceVelocityBreaker(db, 'key-1', 'GADMIN')
      ).resolves.toMatchObject({ resetTripId: 'trip-1' });
      expect(db.creatorProfile.updateMany).toHaveBeenCalled();
   });

   it('rolls back when writing the reset audit log fails', async () => {
      const db = makeDb([], { id: 'trip-1' });
      db.keyCircuitBreakerLog.create.mockRejectedValueOnce(new Error('db down'));

      await expect(
         resetPriceVelocityBreaker(db, 'key-1', 'GADMIN')
      ).rejects.toThrow('db down');
      expect(emitAuditEvent).not.toHaveBeenCalled();
   });

   it('refuses a concurrent duplicate reset when no open trip was closed', async () => {
      const db = makeDb([], { id: 'trip-1' });
      db.priceVelocityBreakerTrip.updateMany.mockResolvedValueOnce({ count: 0 });

      await expect(
         resetPriceVelocityBreaker(db, 'key-1', 'GADMIN')
      ).rejects.toBeInstanceOf(BreakerNotTrippedError);
      expect(db.creatorProfile.updateMany).not.toHaveBeenCalled();
      expect(emitAuditEvent).not.toHaveBeenCalled();
      expect(db.keyCircuitBreakerLog.create).not.toHaveBeenCalled();
   });

   it('maps a serialization conflict to a 409 conflict error', async () => {
      const db = makeDb([], { id: 'trip-1' });
      db.$transaction.mockRejectedValueOnce({ code: 'P2034' });

      await expect(
         resetPriceVelocityBreaker(db, 'key-1', 'GADMIN')
      ).rejects.toBeInstanceOf(BreakerConcurrentModificationError);
   });

   it('resets an on-chain-only trigger by writing a reset watermark', async () => {
      const db = makeDb([], null);
      db.keyCircuitBreakerLog.findFirst.mockResolvedValueOnce(null);

      await expect(
         resetPriceVelocityBreaker(db, 'key-1', 'GADMIN', {
            onChain: {
               active: true,
               triggeredAt: '2026-11-21T09:00:00.000Z',
               velocityPct: 35,
               thresholdPct: 30,
               latestTripId: 'onchain-trip-1',
            },
         })
      ).resolves.toMatchObject({ keyId: 'key-1', resetTripId: null });
      expect(db.keyCircuitBreakerLog.create).toHaveBeenCalledWith({
         data: expect.objectContaining({
            action: 'reset',
            metadata: expect.objectContaining({
               tripId: null,
               onChainTripId: 'onchain-trip-1',
            }),
         }),
      });
   });
});
