// src/modules/indexer/ledger-gap-detection.unit.test.ts
// Unit tests for #1466 — gap detection must read the real network head.
//
// All network and database access is mocked; no infrastructure required.

import {
   detectLedgerGap,
   fetchStellarNetworkHead,
} from './ledger-gap-detection.service';
import { getLatestLedger } from '../../clients/soroban.client';
import {
   getLedgerGapMetrics,
   resetLedgerGapMetrics,
   toPrometheusMetrics,
} from '../../utils/ledger-gap-metrics.utils';
import { prisma } from '../../utils/prisma.utils';
import { logger } from '../../utils/logger.utils';

// ── Mocks ─────────────────────────────────────────────────────────────────────

jest.mock('../../utils/prisma.utils', () => ({
   prisma: {
      indexedLedger: {
         findFirst: jest.fn(),
      },
   },
}));

jest.mock('../../utils/logger.utils', () => ({
   logger: {
      warn: jest.fn(),
      error: jest.fn(),
      info: jest.fn(),
      debug: jest.fn(),
   },
}));

jest.mock('../../clients/soroban.client', () => ({
   getLatestLedger: jest.fn(),
}));

const mockPrisma = prisma as unknown as {
   indexedLedger: { findFirst: jest.Mock };
};
const mockLogger = logger as unknown as { warn: jest.Mock; error: jest.Mock };
const mockGetLatestLedger = getLatestLedger as unknown as jest.Mock;

// ── Helpers ───────────────────────────────────────────────────────────────────

function makeLedgerRecord(ledger: number) {
   return {
      id: 1,
      ledger,
      cursor: `${ledger}-000`,
      updatedAt: new Date('2026-01-01T00:00:00Z'),
   };
}

// ── Tests ─────────────────────────────────────────────────────────────────────

describe('#1466 ledger gap detection reads the network head', () => {
   beforeEach(() => {
      jest.clearAllMocks();
      resetLedgerGapMetrics();
   });

   afterEach(() => {
      jest.useRealTimers();
   });

   describe('network head source', () => {
      it('uses getLatestLedger() for the head', async () => {
         mockPrisma.indexedLedger.findFirst.mockResolvedValue(
            makeLedgerRecord(1_000)
         );
         mockGetLatestLedger.mockResolvedValue({ sequence: 1_000 });

         const result = await detectLedgerGap();

         expect(mockGetLatestLedger).toHaveBeenCalledTimes(1);
         expect(result.currentNetworkHead).toBe(1_000);
      });

      it('reports the head the RPC returns, not a constant', async () => {
         mockPrisma.indexedLedger.findFirst.mockResolvedValue(
            makeLedgerRecord(900)
         );
         mockGetLatestLedger.mockResolvedValue({ sequence: 42_000 });

         const result = await detectLedgerGap();

         expect(result.currentNetworkHead).toBe(42_000);
         expect(result.gapSize).toBe(41_100);
      });
   });

   describe('gap detection', () => {
      it('reports a gap with the correct size and range', async () => {
         mockPrisma.indexedLedger.findFirst.mockResolvedValue(
            makeLedgerRecord(1_000)
         );
         mockGetLatestLedger.mockResolvedValue({ sequence: 1_200 });

         const result = await detectLedgerGap();

         expect(result.status).toBe('gap');
         expect(result.detected).toBe(true);
         expect(result.lastProcessed).toBe(1_000);
         expect(result.gapSize).toBe(200);
         expect(result.gapRange).toEqual({ start: 1_001, end: 1_200 });
      });

      it('reports no gap when the indexer is within the threshold', async () => {
         mockPrisma.indexedLedger.findFirst.mockResolvedValue(
            makeLedgerRecord(1_000)
         );
         mockGetLatestLedger.mockResolvedValue({ sequence: 1_040 });

         const result = await detectLedgerGap();

         expect(result.status).toBe('no_gap');
         expect(result.detected).toBe(false);
         expect(result.gapSize).toBe(40);
         expect(result.gapRange).toBeNull();
      });

      it('treats a gap exactly at the threshold as no gap', async () => {
         mockPrisma.indexedLedger.findFirst.mockResolvedValue(
            makeLedgerRecord(1_000)
         );
         mockGetLatestLedger.mockResolvedValue({ sequence: 1_050 });

         const result = await detectLedgerGap({ threshold: 50 });

         expect(result.status).toBe('no_gap');
         expect(result.gapSize).toBe(50);
      });

      it('uses the configured threshold', async () => {
         mockPrisma.indexedLedger.findFirst.mockResolvedValue(
            makeLedgerRecord(1_000)
         );
         mockGetLatestLedger.mockResolvedValue({ sequence: 1_020 });

         const permissive = await detectLedgerGap({ threshold: 500 });
         const strict = await detectLedgerGap({ threshold: 10 });

         expect(permissive.status).toBe('no_gap');
         expect(strict.status).toBe('gap');
         expect(strict.threshold).toBe(10);
      });

      it('exposes the applied threshold on the result', async () => {
         mockPrisma.indexedLedger.findFirst.mockResolvedValue(
            makeLedgerRecord(1_000)
         );
         mockGetLatestLedger.mockResolvedValue({ sequence: 1_010 });

         const result = await detectLedgerGap();

         expect(typeof result.threshold).toBe('number');
         expect(result.threshold).toBeGreaterThan(0);
      });

      it('does not flag a gap when the indexer is ahead of the head', async () => {
         mockPrisma.indexedLedger.findFirst.mockResolvedValue(
            makeLedgerRecord(1_500)
         );
         mockGetLatestLedger.mockResolvedValue({ sequence: 1_400 });

         const result = await detectLedgerGap();

         expect(result.status).toBe('no_gap');
         expect(result.detected).toBe(false);
         expect(result.gapSize).toBe(-100);
      });
   });

   describe('RPC failure', () => {
      it('reports unknown instead of no gap when the RPC call rejects', async () => {
         mockPrisma.indexedLedger.findFirst.mockResolvedValue(
            makeLedgerRecord(1_000)
         );
         mockGetLatestLedger.mockRejectedValue(new Error('RPC unavailable'));

         const result = await detectLedgerGap();

         expect(result.status).toBe('unknown');
         expect(result.detected).toBe(false);
         expect(result.gapSize).toBeNull();
         expect(result.currentNetworkHead).toBeNull();
         expect(result.gapRange).toBeNull();
         expect(result.error).toBe('RPC unavailable');
      });

      it('does not throw when the RPC call fails', async () => {
         mockPrisma.indexedLedger.findFirst.mockResolvedValue(
            makeLedgerRecord(1_000)
         );
         mockGetLatestLedger.mockRejectedValue(new Error('boom'));

         await expect(detectLedgerGap()).resolves.toMatchObject({
            status: 'unknown',
         });
      });

      it('logs the RPC failure with the last processed ledger', async () => {
         mockPrisma.indexedLedger.findFirst.mockResolvedValue(
            makeLedgerRecord(777)
         );
         mockGetLatestLedger.mockRejectedValue(new Error('boom'));

         await detectLedgerGap();

         const [context] = mockLogger.error.mock.calls[0];
         expect(context).toHaveProperty('latest_processed_ledger', 777);
         expect(context).toHaveProperty('error_reason', 'boom');
      });

      it('reports unknown when the RPC returns no sequence', async () => {
         mockPrisma.indexedLedger.findFirst.mockResolvedValue(
            makeLedgerRecord(1_000)
         );
         mockGetLatestLedger.mockResolvedValue({});

         const result = await detectLedgerGap();

         expect(result.status).toBe('unknown');
         expect(result.error).toMatch(/no valid ledger sequence/i);
      });

      it('reports unknown when the RPC returns a non-positive sequence', async () => {
         mockPrisma.indexedLedger.findFirst.mockResolvedValue(
            makeLedgerRecord(1_000)
         );
         mockGetLatestLedger.mockResolvedValue({ sequence: 0 });

         const result = await detectLedgerGap();

         expect(result.status).toBe('unknown');
      });

      it('reports unknown when the RPC call times out', async () => {
         jest.useFakeTimers();
         mockPrisma.indexedLedger.findFirst.mockResolvedValue(
            makeLedgerRecord(1_000)
         );
         mockGetLatestLedger.mockReturnValue(new Promise(() => undefined));

         const pending = detectLedgerGap();
         await jest.advanceTimersByTimeAsync(30_000);
         const result = await pending;

         expect(result.status).toBe('unknown');
         expect(result.error).toMatch(/timed out/i);
      });

      it('keeps working on the next tick after a failure', async () => {
         mockPrisma.indexedLedger.findFirst.mockResolvedValue(
            makeLedgerRecord(1_000)
         );
         mockGetLatestLedger.mockRejectedValueOnce(new Error('boom'));
         mockGetLatestLedger.mockResolvedValueOnce({ sequence: 1_200 });

         const failed = await detectLedgerGap();
         const recovered = await detectLedgerGap();

         expect(failed.status).toBe('unknown');
         expect(recovered.status).toBe('gap');
         expect(recovered.gapSize).toBe(200);
      });
   });

   describe('no checkpoint', () => {
      it('reports unknown and skips the RPC call when the indexer never ran', async () => {
         mockPrisma.indexedLedger.findFirst.mockResolvedValue(null);

         const result = await detectLedgerGap();

         expect(result.status).toBe('unknown');
         expect(result.detected).toBe(false);
         expect(result.lastProcessed).toBe(0);
         expect(result.gapSize).toBeNull();
         expect(mockGetLatestLedger).not.toHaveBeenCalled();
      });
   });

   describe('metrics', () => {
      it('counts gap, no-gap, and unknown outcomes separately', async () => {
         mockPrisma.indexedLedger.findFirst.mockResolvedValue(
            makeLedgerRecord(1_000)
         );

         mockGetLatestLedger.mockResolvedValueOnce({ sequence: 2_000 });
         await detectLedgerGap();

         mockGetLatestLedger.mockResolvedValueOnce({ sequence: 1_000 });
         await detectLedgerGap();

         mockGetLatestLedger.mockRejectedValueOnce(new Error('boom'));
         await detectLedgerGap();

         const { ledger_gap_checks_total } = getLedgerGapMetrics();
         expect(ledger_gap_checks_total).toEqual({
            gap: 1,
            no_gap: 1,
            unknown: 1,
         });
      });

      it('exposes the last check for the indexer health route', async () => {
         mockPrisma.indexedLedger.findFirst.mockResolvedValue(
            makeLedgerRecord(1_000)
         );
         mockGetLatestLedger.mockResolvedValue({ sequence: 1_300 });

         await detectLedgerGap();

         const { last_check } = getLedgerGapMetrics();
         expect(last_check).toMatchObject({
            status: 'gap',
            lastProcessed: 1_000,
            currentNetworkHead: 1_300,
            gapSize: 300,
         });
         expect(new Date(last_check!.checkedAt).toISOString()).toBe(
            last_check!.checkedAt
         );
      });

      it('starts with an empty last check', () => {
         const { last_check, ledger_gap_ledgers } = getLedgerGapMetrics();

         expect(last_check).toBeNull();
         expect(ledger_gap_ledgers).toBeNull();
      });

      it('renders Prometheus exposition text without a prior check', () => {
         const text = toPrometheusMetrics();

         expect(text).toContain(
            'indexer_ledger_gap_checks_total{status="gap"} 0'
         );
         expect(text).not.toContain('indexer_ledger_gap_ledgers');
      });

      it('renders the last gap reading in Prometheus exposition text', async () => {
         mockPrisma.indexedLedger.findFirst.mockResolvedValue(
            makeLedgerRecord(1_000)
         );
         mockGetLatestLedger.mockResolvedValue({ sequence: 1_400 });

         await detectLedgerGap();

         const text = toPrometheusMetrics();
         expect(text).toContain('indexer_ledger_gap_ledgers 400');
         expect(text).toContain(
            'indexer_ledger_gap_checks_total{status="gap"} 1'
         );
      });
   });

   describe('fetchStellarNetworkHead', () => {
      it('returns the sequence reported by the RPC client', async () => {
         mockGetLatestLedger.mockResolvedValue({ sequence: 9_999 });

         await expect(fetchStellarNetworkHead()).resolves.toBe(9_999);
      });

      it('rejects when the RPC client rejects', async () => {
         mockGetLatestLedger.mockRejectedValue(new Error('network down'));

         await expect(fetchStellarNetworkHead()).rejects.toThrow(
            'network down'
         );
      });

      it('rejects a response without a usable sequence', async () => {
         mockGetLatestLedger.mockResolvedValue({ sequence: undefined });

         await expect(fetchStellarNetworkHead()).rejects.toThrow(
            /no valid ledger sequence/i
         );
      });
   });
});
