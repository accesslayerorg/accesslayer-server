import { prisma } from '../../utils/prisma.utils';
import { getIndexedProtocolStatus } from './protocol-status.service';

jest.mock('../../utils/prisma.utils', () => ({
   prisma: {
      protocolPauseEvent: { findFirst: jest.fn() },
      feeConfigHistory: { findFirst: jest.fn() },
   },
}));

const pauseEvent = prisma.protocolPauseEvent.findFirst as unknown as jest.Mock;
const feeHistory = prisma.feeConfigHistory.findFirst as unknown as jest.Mock;

const pause = (kind: string, ledger: number, at = '2026-12-10T00:00:00Z') => ({
   kind,
   ledger,
   eventIndex: 0,
   occurredAt: new Date(at),
});
const fee = (protocolFeeBps: number, effectiveLedger: number) => ({
   protocolFeeBps,
   effectiveLedger,
   eventIndex: 0,
   effectiveAt: new Date('2026-12-05T00:00:00Z'),
});

describe('getIndexedProtocolStatus', () => {
   beforeEach(() => {
      jest.clearAllMocks();
      pauseEvent.mockResolvedValue(null);
      feeHistory.mockResolvedValue(null);
   });

   it('is unavailable before any protocol event is indexed, with no fabricated values', async () => {
      await expect(getIndexedProtocolStatus()).resolves.toBeNull();
   });

   it('reports a paused protocol as paused, with when and at which ledger', async () => {
      pauseEvent.mockResolvedValue(pause('paused', 500));
      feeHistory.mockResolvedValue(fee(300, 400));
      const status = (await getIndexedProtocolStatus())!;
      expect(status.globalTradingPaused).toBe(true);
      expect(status.pausedAt).toBe('2026-12-10T00:00:00.000Z');
      expect(status.lastUpdatedLedger).toBe(500);
      expect(status.lastUpdatedAt).toBe('2026-12-10T00:00:00.000Z');
   });

   it('reports trading as running again after an unpause event', async () => {
      pauseEvent.mockResolvedValue(pause('unpaused', 600));
      feeHistory.mockResolvedValue(fee(300, 400));
      const status = (await getIndexedProtocolStatus())!;
      expect(status.globalTradingPaused).toBe(false);
      expect(status.pausedAt).toBeNull();
      expect(status.lastUpdatedLedger).toBe(600);
   });

   it('uses the latest indexed fee, not a default of 500', async () => {
      feeHistory.mockResolvedValue(fee(275, 900));
      const status = (await getIndexedProtocolStatus())!;
      expect(status.protocolFeeBps).toBe(275);
      expect(status.lastUpdatedLedger).toBe(900);
      expect(status.lastUpdatedAt).toBe('2026-12-05T00:00:00.000Z');
      expect(status.unavailableFields).not.toContain('protocolFeeBps');
   });

   it('orders both lookups by the newest ledger and event index', async () => {
      pauseEvent.mockResolvedValue(pause('paused', 1));
      await getIndexedProtocolStatus();
      expect(pauseEvent).toHaveBeenCalledWith({
         orderBy: [{ ledger: 'desc' }, { eventIndex: 'desc' }],
      });
      expect(feeHistory).toHaveBeenCalledWith({
         orderBy: [{ effectiveLedger: 'desc' }, { eventIndex: 'desc' }],
      });
   });

   it('returns null for fields with no indexed source and lists them', async () => {
      pauseEvent.mockResolvedValue(pause('paused', 5));
      const status = (await getIndexedProtocolStatus())!;
      expect(status.protocolFeeBps).toBeNull();
      expect(status.treasuryAddress).toBeNull();
      expect(status.lockupDurationSeconds).toBeNull();
      expect(status.minInvestmentAmount).toBeNull();
      expect(status.unavailableFields).toEqual([
         'protocolFeeBps',
         'treasuryAddress',
         'lockupDurationSeconds',
         'minInvestmentAmount',
      ]);
   });
});
