import { prisma } from '../../utils/prisma.utils';
import {
   getCurrentAdmin,
   indexGovernanceEvent,
   IndexedGovernanceEvent,
   listGovernanceEvents,
} from './governance-events.service';

jest.mock('../../utils/prisma.utils', () => ({
   prisma: {
      governanceEvent: {
         upsert: jest.fn(),
         findMany: jest.fn(),
         findFirst: jest.fn(),
      },
   },
}));

const table = prisma.governanceEvent as unknown as {
   upsert: jest.Mock;
   findMany: jest.Mock;
   findFirst: jest.Mock;
};

interface Row extends IndexedGovernanceEvent {
   id: string;
   createdAt: Date;
}

let rows: Row[];

function event(
   overrides: Partial<IndexedGovernanceEvent> = {}
): IndexedGovernanceEvent {
   return {
      type: 'admin_proposed',
      actor: 'GACTOR',
      target: 'GTARGET',
      payload: {},
      ledger: 100,
      txHash: 'tx-1',
      eventIndex: 0,
      ...overrides,
   };
}

/** A stored row created `minutes` minutes after a fixed start. */
function stored(
   id: number,
   minutes: number,
   overrides: Partial<IndexedGovernanceEvent> = {}
): Row {
   return {
      ...event({ txHash: `tx-${id}`, ...overrides }),
      id: `e${String(id).padStart(3, '0')}`,
      createdAt: new Date(Date.UTC(2026, 11, 1, 0, minutes)),
   };
}

beforeEach(() => {
   jest.clearAllMocks();
   rows = [];

   // upsert keyed by (txHash, eventIndex): create once, update is empty.
   table.upsert.mockImplementation(async args => {
      const { txHash, eventIndex } = args.where.txHash_eventIndex;
      const existing = rows.find(
         r => r.txHash === txHash && r.eventIndex === eventIndex
      );
      if (existing) return existing;
      const created: Row = {
         ...args.create,
         id: `e${String(rows.length + 1).padStart(3, '0')}`,
         createdAt: new Date(Date.UTC(2026, 11, 1, 0, rows.length)),
      };
      rows.push(created);
      return created;
   });

   // findMany understands the type filter, cursor window, ordering and take.
   table.findMany.mockImplementation(async args => {
      let result = [...rows];
      if (args.where.type)
         result = result.filter(r => r.type === args.where.type);
      if (args.where.OR) {
         const [older, tie] = args.where.OR;
         result = result.filter(
            r =>
               r.createdAt < older.createdAt.lt ||
               (r.createdAt.getTime() === tie.createdAt.getTime() &&
                  r.id < tie.id.lt)
         );
      }
      result.sort(
         (a, b) =>
            b.createdAt.getTime() - a.createdAt.getTime() ||
            (a.id < b.id ? 1 : -1)
      );
      return result.slice(0, args.take);
   });

   // findFirst understands the type filter and ledger-descending order.
   table.findFirst.mockImplementation(
      async args =>
         rows
            .filter(r => r.type === args.where.type)
            .sort((a, b) => (b.ledger ?? 0) - (a.ledger ?? 0))[0] ?? null
   );
});

describe('indexGovernanceEvent', () => {
   it('upserts by transaction hash and event index with an empty update', async () => {
      await indexGovernanceEvent(event());
      expect(table.upsert).toHaveBeenCalledWith({
         where: { txHash_eventIndex: { txHash: 'tx-1', eventIndex: 0 } },
         create: event(),
         update: {},
      });
   });

   it('is a no-op the second time the same event is indexed', async () => {
      const first = await indexGovernanceEvent(event());
      const second = await indexGovernanceEvent(
         event({ actor: 'GOTHER', payload: { changed: true } })
      );
      expect(rows).toHaveLength(1);
      expect(second).toBe(first);
      expect(rows[0].actor).toBe('GACTOR');
   });

   it('stores events that differ in event index or transaction separately', async () => {
      await indexGovernanceEvent(event());
      await indexGovernanceEvent(event({ eventIndex: 1 }));
      await indexGovernanceEvent(event({ txHash: 'tx-2' }));
      expect(rows).toHaveLength(3);
   });
});

describe('listGovernanceEvents', () => {
   it('filters by type', async () => {
      rows = [
         stored(1, 1, { type: 'admin_proposed' }),
         stored(2, 2, { type: 'ceiling_raised' }),
         stored(3, 3, { type: 'admin_proposed' }),
      ];
      const result = await listGovernanceEvents('admin_proposed');
      expect(result.items.map(i => i.id)).toEqual(['e003', 'e001']);
      expect(table.findMany.mock.calls[0][0].where.type).toBe('admin_proposed');
      expect(result.next).toBeNull();
   });

   it('returns every type, newest first, when no filter is given', async () => {
      rows = [stored(1, 1), stored(2, 2, { type: 'ceiling_raised' })];
      const result = await listGovernanceEvents();
      expect(result.items.map(i => i.id)).toEqual(['e002', 'e001']);
   });

   it('pages with a cursor that yields the following page', async () => {
      rows = Array.from({ length: 60 }, (_, i) => stored(i + 1, i + 1));
      const first = await listGovernanceEvents();
      expect(first.items).toHaveLength(50);
      expect(first.items[0].id).toBe('e060');
      expect(first.next).not.toBeNull();

      const second = await listGovernanceEvents(undefined, first.next!);
      expect(second.items).toHaveLength(10);
      expect(second.items[0].id).toBe('e010');
      expect(second.items[9].id).toBe('e001');
      expect(second.next).toBeNull();
   });

   it('keeps the type filter on following pages', async () => {
      rows = Array.from({ length: 60 }, (_, i) =>
         stored(i + 1, i + 1, {
            type: i % 2 === 0 ? 'admin_proposed' : 'ceiling_raised',
         })
      );
      const first = await listGovernanceEvents('admin_proposed');
      expect(first.items).toHaveLength(30);
      expect(first.items.every(i => i.type === 'admin_proposed')).toBe(true);
      expect(first.next).toBeNull();
   });
});

describe('getCurrentAdmin', () => {
   it('returns nulls when there are no events', async () => {
      await expect(getCurrentAdmin()).resolves.toEqual({
         currentAdmin: null,
         pendingAdmin: null,
         pendingExpiresAt: null,
      });
   });

   it('takes the current admin from the latest accepted event and the pending admin from the latest proposal', async () => {
      rows = [
         stored(1, 1, { type: 'admin_accepted', actor: 'GOLD', ledger: 10 }),
         stored(2, 2, {
            type: 'admin_accepted',
            actor: 'GCURRENT',
            ledger: 20,
         }),
         stored(3, 3, {
            type: 'admin_proposed',
            target: 'GOLDPENDING',
            ledger: 15,
         }),
         stored(4, 4, {
            type: 'admin_proposed',
            target: 'GPENDING',
            ledger: 25,
         }),
      ];
      const result = await getCurrentAdmin();
      expect(result.currentAdmin).toBe('GCURRENT');
      expect(result.pendingAdmin).toBe('GPENDING');
      expect(table.findFirst).toHaveBeenCalledWith({
         where: { type: 'admin_accepted' },
         orderBy: { ledger: 'desc' },
      });
   });

   it('reads the pending expiry from the proposal payload', async () => {
      rows = [
         stored(1, 1, { type: 'admin_accepted', actor: 'GCURRENT' }),
         stored(2, 2, {
            type: 'admin_proposed',
            target: 'GPENDING',
            payload: { expiresAt: '2026-12-31T00:00:00Z' },
         }),
      ];
      expect((await getCurrentAdmin()).pendingExpiresAt).toBe(
         '2026-12-31T00:00:00Z'
      );
   });

   it('returns a null expiry when the payload has none, and an admin without a proposal', async () => {
      rows = [stored(1, 1, { type: 'admin_accepted', actor: 'GCURRENT' })];
      await expect(getCurrentAdmin()).resolves.toEqual({
         currentAdmin: 'GCURRENT',
         pendingAdmin: null,
         pendingExpiresAt: null,
      });
      rows.push(stored(2, 2, { type: 'admin_proposed', target: 'GPENDING' }));
      expect((await getCurrentAdmin()).pendingExpiresAt).toBeNull();
   });
});
