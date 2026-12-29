// src/modules/indexer/ledger-lag-warning.unit.test.ts
// Unit tests for #602 and #1466 — ledger gap detection reads the real network
// head, emits structured warnings, and reports RPC failures as unknown.
//
// Uses jest mocks — no database or network required.

import {
   detectLedgerGap,
   getLastLedgerGapResult,
   resetLastLedgerGapResult,
} from './ledger-gap-detection.service';
import { prisma } from '../../utils/prisma.utils';
import { logger } from '../../utils/logger.utils';
import { getLatestLedger } from '../../clients/soroban.client';
import { envConfig } from '../../config';
import {
   getLedgerGapMetrics,
   resetLedgerGapMetrics,
} from '../../utils/ledger-gap-metrics.utils';

// ── Mocks ─────────────────────────────────────────────────────────────────────

jest.mock('../../config', () => ({
   envConfig: {
      INDEXER_LEDGER_GAP_THRESHOLD_LEDGERS: 50,
   },
}));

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

const MOCK_NETWORK_HEAD = 12_400;

const mockPrisma = prisma as unknown as {
   indexedLedger: { findFirst: jest.Mock };
};

const mockLogger = logger as unknown as {
   warn: jest.Mock;
   error: jest.Mock;
};

const mockGetLatestLedger = getLatestLedger as jest.MockedFunction<
   typeof getLatestLedger
>;

const mutableConfig = envConfig as unknown as {
   INDEXER_LEDGER_GAP_THRESHOLD_LEDGERS: number;
};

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

describe('#602 / #1466 indexer ledger gap detection', () => {
   beforeEach(() => {
      jest.clearAllMocks();
      mutableConfig.INDEXER_LEDGER_GAP_THRESHOLD_LEDGERS = 50;
      resetLastLedgerGapResult();
      resetLedgerGapMetrics();
      mockGetLatestLedger.mockResolvedValue({ sequence: MOCK_NETWORK_HEAD });
   });

   // ── Warning emitted when gap > threshold ──────────────────────────────────

   it('emits a warn log when gap exceeds 50 ledgers', async () => {
      // gap = 12_400 - 100 = 12_300 (> 50)
      mockPrisma.indexedLedger.findFirst.mockResolvedValue(
         makeLedgerRecord(100)
      );

      await detectLedgerGap();

      expect(mockLogger.warn).toHaveBeenCalledTimes(1);
   });

   it('warn log contains latest_processed_ledger field', async () => {
      mockPrisma.indexedLedger.findFirst.mockResolvedValue(
         makeLedgerRecord(100)
      );

      await detectLedgerGap();

      const [logContext] = mockLogger.warn.mock.calls[0];
      expect(logContext).toHaveProperty('latest_processed_ledger', 100);
   });

   it('warn log contains latest_network_ledger field from getLatestLedger', async () => {
      mockPrisma.indexedLedger.findFirst.mockResolvedValue(
         makeLedgerRecord(100)
      );

      await detectLedgerGap();

      const [logContext] = mockLogger.warn.mock.calls[0];
      expect(logContext).toHaveProperty(
         'latest_network_ledger',
         MOCK_NETWORK_HEAD
      );
   });

   it('warn log contains gap field with correct value', async () => {
      const processedLedger = 100;
      mockPrisma.indexedLedger.findFirst.mockResolvedValue(
         makeLedgerRecord(processedLedger)
      );

      await detectLedgerGap();

      const [logContext] = mockLogger.warn.mock.calls[0];
      expect(logContext).toHaveProperty(
         'gap',
         MOCK_NETWORK_HEAD - processedLedger
      );
   });

   it('warn log contains detected_at field as ISO string', async () => {
      mockPrisma.indexedLedger.findFirst.mockResolvedValue(
         makeLedgerRecord(100)
      );

      await detectLedgerGap();

      const [logContext] = mockLogger.warn.mock.calls[0];
      expect(logContext).toHaveProperty('detected_at');
      // Must be a valid ISO 8601 timestamp
      expect(() => new Date(logContext.detected_at as string)).not.toThrow();
      expect(new Date(logContext.detected_at as string).toISOString()).toBe(
         logContext.detected_at
      );
   });

   it('all four required fields are present in a single warn call', async () => {
      mockPrisma.indexedLedger.findFirst.mockResolvedValue(
         makeLedgerRecord(100)
      );

      await detectLedgerGap();

      const [logContext] = mockLogger.warn.mock.calls[0];
      expect(logContext).toHaveProperty('latest_processed_ledger');
      expect(logContext).toHaveProperty('latest_network_ledger');
      expect(logContext).toHaveProperty('gap');
      expect(logContext).toHaveProperty('detected_at');
   });

   it('returns detected: true and the correct gap size when gap > 50', async () => {
      const processedLedger = 100;
      mockPrisma.indexedLedger.findFirst.mockResolvedValue(
         makeLedgerRecord(processedLedger)
      );

      const result = await detectLedgerGap();

      expect(result.status).toBe('gap');
      expect(result.detected).toBe(true);
      expect(result.lastProcessed).toBe(processedLedger);
      expect(result.currentNetworkHead).toBe(MOCK_NETWORK_HEAD);
      expect(result.gapSize).toBe(MOCK_NETWORK_HEAD - processedLedger);
      expect(result.gapRange).toEqual({
         start: processedLedger + 1,
         end: MOCK_NETWORK_HEAD,
      });
   });

   // ── Warning NOT emitted when gap ≤ threshold ──────────────────────────────

   it('does not emit a warn log when gap is exactly 50', async () => {
      // gap = 12_400 - 12_350 = 50 (not > 50)
      mockPrisma.indexedLedger.findFirst.mockResolvedValue(
         makeLedgerRecord(MOCK_NETWORK_HEAD - 50)
      );

      await detectLedgerGap();

      expect(mockLogger.warn).not.toHaveBeenCalled();
   });

   it('does not emit a warn log when gap is 0', async () => {
      mockPrisma.indexedLedger.findFirst.mockResolvedValue(
         makeLedgerRecord(MOCK_NETWORK_HEAD)
      );

      await detectLedgerGap();

      expect(mockLogger.warn).not.toHaveBeenCalled();
   });

   it('does not emit a warn log when gap is less than 50', async () => {
      // gap = 12_400 - 12_360 = 40 (< 50)
      mockPrisma.indexedLedger.findFirst.mockResolvedValue(
         makeLedgerRecord(MOCK_NETWORK_HEAD - 40)
      );

      await detectLedgerGap();

      expect(mockLogger.warn).not.toHaveBeenCalled();
   });

   it('returns status ok and detected: false when gap is ≤ 50', async () => {
      mockPrisma.indexedLedger.findFirst.mockResolvedValue(
         makeLedgerRecord(MOCK_NETWORK_HEAD - 30)
      );

      const result = await detectLedgerGap();

      expect(result.status).toBe('ok');
      expect(result.detected).toBe(false);
      expect(result.gapSize).toBe(30);
      expect(result.gapRange).toBeNull();
   });

   // ── Warn emitted on every tick while gap persists ─────────────────────────

   it('emits a warn log on every call while gap persists', async () => {
      mockPrisma.indexedLedger.findFirst.mockResolvedValue(
         makeLedgerRecord(100)
      );

      await detectLedgerGap();
      await detectLedgerGap();
      await detectLedgerGap();

      expect(mockLogger.warn).toHaveBeenCalledTimes(3);
      expect(getLedgerGapMetrics().indexer_ledger_gap_detected_total).toBe(3);
   });

   // ── Configurable threshold ────────────────────────────────────────────────

   it('uses INDEXER_LEDGER_GAP_THRESHOLD_LEDGERS from config', async () => {
      mutableConfig.INDEXER_LEDGER_GAP_THRESHOLD_LEDGERS = 10;
      mockPrisma.indexedLedger.findFirst.mockResolvedValue(
         makeLedgerRecord(MOCK_NETWORK_HEAD - 20)
      );

      const result = await detectLedgerGap();

      expect(result.status).toBe('gap');
      expect(result.detected).toBe(true);
      expect(result.gapSize).toBe(20);
      expect(result.thresholdLedgers).toBe(10);
   });

   it('does not report a gap when config threshold is above the gap size', async () => {
      mutableConfig.INDEXER_LEDGER_GAP_THRESHOLD_LEDGERS = 100;
      mockPrisma.indexedLedger.findFirst.mockResolvedValue(
         makeLedgerRecord(MOCK_NETWORK_HEAD - 20)
      );

      const result = await detectLedgerGap();

      expect(result.status).toBe('ok');
      expect(result.detected).toBe(false);
      expect(result.gapSize).toBe(20);
      expect(result.thresholdLedgers).toBe(100);
   });

   // ── RPC failures are reported as unknown, not as no gap ───────────────────

   it('reports unknown without throwing when the RPC call fails', async () => {
      mockPrisma.indexedLedger.findFirst.mockResolvedValue(
         makeLedgerRecord(100)
      );
      mockGetLatestLedger.mockRejectedValue(new Error('RPC timeout'));

      const result = await detectLedgerGap();

      expect(result.status).toBe('unknown');
      expect(result.detected).toBe(false);
      expect(result.lastProcessed).toBe(100);
      expect(result.currentNetworkHead).toBeNull();
      expect(result.gapSize).toBeNull();
      expect(result.gapRange).toBeNull();
      expect(result.error).toBe('RPC timeout');
      expect(mockLogger.error).not.toHaveBeenCalled();
      expect(mockLogger.warn).toHaveBeenCalledTimes(1);
      expect(getLedgerGapMetrics().indexer_ledger_gap_unknown_total).toBe(1);
   });

   it('reports unknown when getLatestLedger returns no sequence', async () => {
      mockPrisma.indexedLedger.findFirst.mockResolvedValue(
         makeLedgerRecord(100)
      );
      mockGetLatestLedger.mockResolvedValue({});

      const result = await detectLedgerGap();

      expect(result.status).toBe('unknown');
      expect(result.detected).toBe(false);
      expect(result.gapSize).toBeNull();
      expect(result.currentNetworkHead).toBeNull();
   });

   it('stores the last result and metrics for the health route', async () => {
      mockPrisma.indexedLedger.findFirst.mockResolvedValue(
         makeLedgerRecord(100)
      );

      await detectLedgerGap();

      expect(getLastLedgerGapResult()).toEqual(
         expect.objectContaining({
            status: 'gap',
            lastProcessed: 100,
            currentNetworkHead: MOCK_NETWORK_HEAD,
            gapSize: MOCK_NETWORK_HEAD - 100,
         })
      );

      const metrics = getLedgerGapMetrics();
      expect(metrics.indexer_ledger_gap_checks_total).toBe(1);
      expect(metrics.indexer_ledger_gap_detected_total).toBe(1);
      expect(metrics.indexer_ledger_gap_last_status).toBe('gap');
      expect(metrics.indexer_ledger_gap_last_size).toBe(
         MOCK_NETWORK_HEAD - 100
      );
   });
});
