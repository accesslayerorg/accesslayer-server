import {
   findForkPoint,
   ingestLedger,
   MAX_FORK_WALKBACK_LEDGERS,
   rollbackToLedger,
} from './reorg-guard.service';
import { prisma } from '../../utils/prisma.utils';

jest.mock('../../utils/prisma.utils', () => ({
   prisma: {
      ledgerCheckpoint: { findMany: jest.fn(), findUnique: jest.fn() },
      $transaction: jest.fn(),
   },
}));
jest.mock('../../utils/logger.utils', () => ({
   logger: { debug: jest.fn(), warn: jest.fn() },
}));
jest.mock('./ledger-checkpoint.service', () => ({
   computeBatchHash: () => 'batch',
}));
jest.mock('./indexer-pipeline.service', () => ({
   processTradeEvents: jest.fn(),
}));
jest.mock('../keys/key-milestones.service', () => ({
   getTierForSupply: () => 'NONE',
}));

const db = jest.mocked(prisma);
const header = {
   sequence: 1001,
   hash: 'canonical-1001',
   previousLedgerHash: 'canonical-1000',
};
const tradeAt = new Date('2026-01-02T00:00:00Z');
const survivorAt = new Date('2026-01-01T00:00:00Z');
const abandonedTrade = {
   id: 'abandoned',
   eventType: 'KEY_BOUGHT',
   actor: 'buyer',
   creatorId: 'creator',
   tradeAt,
};

function rollbackFixture() {
   return {
      ingestedEvent: {
         findMany: jest
            .fn()
            .mockResolvedValueOnce([abandonedTrade])
            .mockResolvedValue([]),
         updateMany: jest.fn(),
      },
      ledgerCheckpoint: {
         count: jest.fn().mockResolvedValueOnce(1).mockResolvedValue(0),
         deleteMany: jest.fn(),
         upsert: jest.fn(),
      },
      activity: {
         deleteMany: jest.fn(),
         findMany: jest
            .fn()
            .mockResolvedValue([
               {
                  type: 'KEY_BOUGHT',
                  payload: { amount: 2, price_at_trade: '30000000' },
                  createdAt: survivorAt,
               },
            ]),
      },
      trade: { deleteMany: jest.fn() },
      creatorPriceHistory: {
         deleteMany: jest.fn(),
         findFirst: jest
            .fn()
            .mockResolvedValue({ price: '30000000', recordedAt: survivorAt }),
      },
      creatorPriceSnapshot: { upsert: jest.fn(), deleteMany: jest.fn() },
      walletHoldingSnapshot: { deleteMany: jest.fn() },
      keyOwnership: {
         findUnique: jest.fn().mockResolvedValue({ id: 'position' }),
         update: jest.fn(),
      },
      creatorProfile: { update: jest.fn() },
   };
}

beforeEach(() => {
   jest.resetAllMocks();
});

describe('fork walkback boundaries', () => {
   it.each([true, false])(
      'checks the oldest allowed ledger (matching: %s)',
      async matches => {
         db.ledgerCheckpoint.findMany.mockResolvedValue(
            Array.from({ length: MAX_FORK_WALKBACK_LEDGERS }, (_, index) => ({
               ledger: 1000 - index,
               ledgerHash: 'stored',
            })) as never
         );
         const fetchHeader = jest.fn(async (sequence: number) => ({
            sequence,
            hash: sequence === 1 && matches ? 'stored' : 'canonical',
            previousLedgerHash: null,
         }));

         await expect(findForkPoint(header, fetchHeader)).resolves.toBe(
            matches ? 1 : 0
         );
         expect(db.ledgerCheckpoint.findMany).toHaveBeenCalledWith(
            expect.objectContaining({
               take: MAX_FORK_WALKBACK_LEDGERS,
               orderBy: { ledger: 'desc' },
            })
         );
         expect(fetchHeader).toHaveBeenCalledTimes(
            MAX_FORK_WALKBACK_LEDGERS - 1
         );
         expect(fetchHeader).toHaveBeenLastCalledWith(1);
      }
   );

   it('uses the predecessor when there are no stored checkpoints', async () => {
      db.ledgerCheckpoint.findMany.mockResolvedValue([]);
      await expect(findForkPoint(header)).resolves.toBe(1000);
   });
});

describe('rollback boundaries', () => {
   it('reverses each affected record type and a repeated rollback finds no remaining work', async () => {
      const tx = rollbackFixture();
      db.$transaction.mockImplementation(async callback =>
         callback(tx as never)
      );

      await expect(rollbackToLedger(999)).resolves.toEqual({
         reorgedLedgerCount: 1,
         affectedEventCount: 1,
      });
      expect(tx.ingestedEvent.findMany).toHaveBeenCalledWith({
         where: { ledgerSequence: { gt: 999 }, status: 'CONFIRMED' },
      });
      expect(tx.ingestedEvent.updateMany).toHaveBeenCalledWith({
         where: { id: { in: ['abandoned'] } },
         data: { status: 'REORGED', reorgedAt: expect.any(Date) },
      });
      expect(tx.activity.deleteMany).toHaveBeenCalledWith({
         where: {
            type: { in: ['KEY_BOUGHT', 'KEY_SOLD'] },
            payload: { path: ['ledger_sequence'], gt: 999 },
         },
      });
      expect(tx.trade.deleteMany).toHaveBeenCalledWith({
         where: { ledger: { gt: 999 } },
      });
      expect(tx.creatorPriceHistory.deleteMany).toHaveBeenCalledWith({
         where: { creatorId: 'creator', recordedAt: { gte: tradeAt } },
      });
      expect(tx.creatorPriceSnapshot.upsert).toHaveBeenCalledWith(
         expect.objectContaining({
            where: { creatorId: 'creator' },
            update: { currentPrice: '30000000', lastTradeAt: survivorAt },
         })
      );
      expect(tx.walletHoldingSnapshot.deleteMany).toHaveBeenCalledWith({
         where: {
            ownerAddress: 'buyer',
            creatorId: 'creator',
            recordedAt: { gte: tradeAt },
         },
      });
      expect(tx.keyOwnership.update).toHaveBeenCalledWith({
         where: {
            ownerAddress_creatorId: {
               ownerAddress: 'buyer',
               creatorId: 'creator',
            },
         },
         data: {
            balance: 2,
            costBasis: 3,
            realisedPnl: 0,
            lastBuyAt: survivorAt,
         },
      });
      expect(tx.creatorProfile.update).toHaveBeenCalledWith(
         expect.objectContaining({
            where: { id: 'creator' },
            data: expect.objectContaining({ circulatingSupply: 2 }),
         })
      );
      expect(tx.ledgerCheckpoint.deleteMany).toHaveBeenCalledWith({
         where: { ledger: { gt: 999 } },
      });

      await expect(rollbackToLedger(999)).resolves.toEqual({
         reorgedLedgerCount: 0,
         affectedEventCount: 0,
      });
      expect(tx.keyOwnership.update).toHaveBeenCalledTimes(1);
      expect(tx.creatorProfile.update).toHaveBeenCalledTimes(1);
   });

   it('removes a price snapshot when no history survives', async () => {
      const tx = rollbackFixture();
      tx.creatorPriceHistory.findFirst.mockResolvedValue(null);
      db.$transaction.mockImplementation(async callback =>
         callback(tx as never)
      );

      await rollbackToLedger(999);
      expect(tx.creatorPriceSnapshot.deleteMany).toHaveBeenCalledWith({
         where: { creatorId: 'creator' },
      });
      expect(tx.creatorPriceSnapshot.upsert).not.toHaveBeenCalled();
   });

   it('propagates mid-transaction failure before processing or advancing the checkpoint', async () => {
      const tx = rollbackFixture();
      db.ledgerCheckpoint.findUnique.mockResolvedValue({
         ledgerHash: 'old-parent',
      } as never);
      db.ledgerCheckpoint.findMany.mockResolvedValue([
         { ledger: 1000, ledgerHash: 'old-parent' },
      ] as never);
      db.$transaction.mockImplementation(async callback =>
         callback(tx as never)
      );
      tx.trade.deleteMany.mockRejectedValue(new Error('trade deletion failed'));
      const processEvents = jest.fn();

      await expect(ingestLedger(header, [], { processEvents })).rejects.toThrow(
         'trade deletion failed'
      );
      expect(db.$transaction).toHaveBeenCalledTimes(1);
      expect(tx.ingestedEvent.updateMany).toHaveBeenCalledTimes(1);
      expect(tx.ledgerCheckpoint.deleteMany).not.toHaveBeenCalled();
      expect(tx.ledgerCheckpoint.upsert).not.toHaveBeenCalled();
      expect(processEvents).not.toHaveBeenCalled();
   });

   it('replays canonical checkpoints in order and skips rollback on a matching parent', async () => {
      const tx = rollbackFixture();
      db.ledgerCheckpoint.findUnique
         .mockResolvedValueOnce({ ledgerHash: 'old-parent' } as never)
         .mockResolvedValueOnce({ ledgerHash: 'canonical-1000' } as never);
      db.ledgerCheckpoint.findMany.mockResolvedValue([
         { ledger: 1000, ledgerHash: 'old-parent' },
         { ledger: 999, ledgerHash: 'canonical-999' },
      ] as never);
      db.$transaction.mockImplementation(async callback =>
         callback(tx as never)
      );
      const deps = {
         fetchHeader: async (sequence: number) => ({
            sequence,
            hash: 'canonical-' + sequence,
            previousLedgerHash: 'canonical-' + (sequence - 1),
         }),
         fetchEvents: async () => [],
         processEvents: jest.fn(),
      };

      await expect(ingestLedger(header, [], deps)).resolves.toMatchObject({
         reorgDetected: true,
         forkPoint: 999,
         reingestedLedgers: [1000],
      });
      await expect(ingestLedger(header, [], deps)).resolves.toMatchObject({
         reorgDetected: false,
         reingestedLedgers: [],
      });
      expect(
         tx.ledgerCheckpoint.upsert.mock.calls.map(([arg]) => [
            arg.where.ledger,
            arg.create.ledgerHash,
            arg.create.lastProcessedEventIndex,
         ])
      ).toEqual([
         [1000, 'canonical-1000', 0],
         [1001, 'canonical-1001', 0],
         [1001, 'canonical-1001', 0],
      ]);
      expect(tx.ledgerCheckpoint.deleteMany).toHaveBeenCalledTimes(1);
   });
});
