// src/modules/indexer/circuit-breaker-indexer.service.test.ts

jest.mock('../../utils/prisma.utils', () => ({
   prisma: {
      creatorProfile: { findFirst: jest.fn() },
      circuitBreakerTrip: { create: jest.fn() },
      keyCircuitBreakerLog: { create: jest.fn() },
      $transaction: jest.fn(),
   },
}));

jest.mock('../../utils/logger.utils', () => ({
   logger: {
      info: jest.fn(),
      warn: jest.fn(),
      error: jest.fn(),
      debug: jest.fn(),
   },
}));

import { envConfig } from '../../config';
import { prisma } from '../../utils/prisma.utils';
import { processCircuitBreakerEvents } from './circuit-breaker-indexer.service';

const mockPrisma = prisma as unknown as {
   creatorProfile: { findFirst: jest.Mock };
   circuitBreakerTrip: { create: jest.Mock };
   keyCircuitBreakerLog: { create: jest.Mock };
   $transaction: jest.Mock;
};

const originalFetch = global.fetch;
const originalWebhookUrl = envConfig.CIRCUIT_BREAKER_ALERT_WEBHOOK_URL as
   | string
   | undefined;

const baseEvent = {
   eventType: 'CIRCUIT_BREAKER_TRIPPED',
   keyId: 'key-1',
   creatorWallet: 'GCREATORWALLET',
   actualBps: 3500,
   maxBps: 3000,
   ledger: 1234,
   txHash: 'tx-1',
   eventIndex: 0,
   occurredAt: '2026-09-28T12:00:00.000Z',
};

beforeEach(() => {
   jest.clearAllMocks();
   global.fetch = jest.fn(async () => ({ ok: true, status: 200 })) as never;
   (envConfig as { CIRCUIT_BREAKER_ALERT_WEBHOOK_URL?: string }).CIRCUIT_BREAKER_ALERT_WEBHOOK_URL =
      'https://admin.example.com/hooks/circuit-breaker';
   mockPrisma.$transaction.mockImplementation(
      async (fn: (tx: typeof mockPrisma) => Promise<unknown>) => fn(mockPrisma)
   );
   mockPrisma.creatorProfile.findFirst.mockResolvedValue({
      id: 'key-1',
      user: { stellarWallet: { address: 'GRESOLVEDWALLET' } },
   });
   mockPrisma.circuitBreakerTrip.create.mockResolvedValue({ id: 'trip-1' });
   mockPrisma.keyCircuitBreakerLog.create.mockResolvedValue({ id: 'log-1' });
});

afterEach(() => {
   global.fetch = originalFetch;
   (envConfig as { CIRCUIT_BREAKER_ALERT_WEBHOOK_URL?: string }).CIRCUIT_BREAKER_ALERT_WEBHOOK_URL =
      originalWebhookUrl;
});

describe('processCircuitBreakerEvents', () => {
   it('indexes a trip with the correct actual bps and timestamp', async () => {
      await processCircuitBreakerEvents([baseEvent]);

      expect(mockPrisma.circuitBreakerTrip.create).toHaveBeenCalledWith({
         data: expect.objectContaining({
            keyId: 'key-1',
            creatorWallet: 'GCREATORWALLET',
            actualBps: 3500,
            maxBps: 3000,
            ledger: 1234,
            txHash: 'tx-1',
            eventIndex: 0,
            occurredAt: new Date('2026-09-28T12:00:00.000Z'),
         }),
      });
   });

   it('resolves the creator wallet from the profile when the event omits it', async () => {
      await processCircuitBreakerEvents([
         { ...baseEvent, creatorWallet: null },
      ]);

      expect(mockPrisma.circuitBreakerTrip.create).toHaveBeenCalledWith({
         data: expect.objectContaining({ creatorWallet: 'GRESOLVEDWALLET' }),
      });
   });

   it('does not double-index duplicate events in the same batch', async () => {
      await processCircuitBreakerEvents([baseEvent, { ...baseEvent }]);

      expect(mockPrisma.circuitBreakerTrip.create).toHaveBeenCalledTimes(1);
   });

   it('skips a replay that violates the unique constraint', async () => {
      mockPrisma.circuitBreakerTrip.create.mockRejectedValue({
         code: 'P2002',
      });

      await expect(
         processCircuitBreakerEvents([baseEvent])
      ).resolves.not.toThrow();
   });

   it('skips events missing required fields', async () => {
      await processCircuitBreakerEvents([
         { ...baseEvent, actualBps: undefined } as never,
      ]);

      expect(mockPrisma.circuitBreakerTrip.create).not.toHaveBeenCalled();
   });

   it('skips events for unknown keys', async () => {
      mockPrisma.creatorProfile.findFirst.mockResolvedValue(null);

      await processCircuitBreakerEvents([baseEvent]);

      expect(mockPrisma.circuitBreakerTrip.create).not.toHaveBeenCalled();
   });

   it('ignores unrelated event types', async () => {
      await processCircuitBreakerEvents([
         { ...baseEvent, eventType: 'KEY_BOUGHT' },
      ]);

      expect(mockPrisma.circuitBreakerTrip.create).not.toHaveBeenCalled();
   });

   it('writes an audit log entry and posts the trigger webhook for a new on-chain trip', async () => {
      await processCircuitBreakerEvents([baseEvent]);

      expect(mockPrisma.keyCircuitBreakerLog.create).toHaveBeenCalledWith({
         data: expect.objectContaining({
            keyId: 'key-1',
            action: 'triggered',
            velocityPct: '35.000000',
            thresholdPct: '30.000000',
            metadata: expect.objectContaining({
               source: 'on_chain',
               txHash: 'tx-1',
               ledger: 1234,
               eventIndex: 0,
            }),
         }),
      });
      expect(global.fetch).toHaveBeenCalledTimes(1);
      const [url, init] = (global.fetch as jest.Mock).mock.calls[0];
      expect(url).toBe('https://admin.example.com/hooks/circuit-breaker');
      expect(JSON.parse(init.body)).toEqual(
         expect.objectContaining({
            type: 'circuit_breaker_triggered',
            keyId: 'key-1',
            velocityPct: 35,
            thresholdPct: 30,
            triggeredAt: '2026-09-28T12:00:00.000Z',
            source: 'on_chain',
         })
      );
   });

   it('omits thresholdPct from the webhook when maxBps is unknown', async () => {
      await processCircuitBreakerEvents([{ ...baseEvent, maxBps: null }]);

      const [, init] = (global.fetch as jest.Mock).mock.calls[0];
      expect(JSON.parse(init.body)).not.toHaveProperty('thresholdPct');
      expect(mockPrisma.keyCircuitBreakerLog.create).toHaveBeenCalledWith({
         data: expect.objectContaining({
            velocityPct: '35.000000',
            thresholdPct: null,
         }),
      });
   });

   it('does not write a second audit log entry or webhook on a replay', async () => {
      mockPrisma.circuitBreakerTrip.create.mockRejectedValue({ code: 'P2002' });

      await expect(
         processCircuitBreakerEvents([baseEvent])
      ).resolves.not.toThrow();
      expect(mockPrisma.keyCircuitBreakerLog.create).not.toHaveBeenCalled();
      expect(global.fetch).not.toHaveBeenCalled();
   });
});
