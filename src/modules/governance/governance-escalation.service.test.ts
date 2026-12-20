import { prisma } from '../../utils/prisma.utils';
import {
   computeParticipationRate,
   ESCALATING_PROPOSALS_PAGE_SIZE,
   getEscalatingProposals,
} from './governance-escalation.service';

jest.mock('../../utils/prisma.utils', () => ({
   prisma: {
      governanceProposal: { findMany: jest.fn() },
      governanceVote: { aggregate: jest.fn() },
   },
}));

const findMany = prisma.governanceProposal.findMany as unknown as jest.Mock;
const aggregate = prisma.governanceVote.aggregate as unknown as jest.Mock;

interface Row {
   id: string;
   keyId: string;
   proposalId: string;
   title: string;
   status: string;
   escalationCount: number;
   maxEscalations: number;
   originalDeadline: Date | null;
   extendedDeadline: Date | null;
   escalatedAt: Date | null;
   totalVotingWeight: string;
}

function row(id: number, overrides: Partial<Row> = {}): Row {
   return {
      id: `p${String(id).padStart(3, '0')}`,
      keyId: 'key-1',
      proposalId: `proposal-${id}`,
      title: `Proposal ${id}`,
      status: 'active',
      escalationCount: 1,
      maxEscalations: 3,
      originalDeadline: new Date('2026-12-01T00:00:00Z'),
      extendedDeadline: new Date('2026-12-08T00:00:00Z'),
      escalatedAt: new Date('2026-12-02T00:00:00Z'),
      totalVotingWeight: '100',
      ...overrides,
   };
}

/** Makes findMany behave like a table filtered by `where` and paged by `cursor`. */
function useTable(rows: Row[]) {
   findMany.mockImplementation(
      async (args: {
         where: { escalationCount: { gt: number }; status: string };
         take: number;
         skip?: number;
         cursor?: { id: string };
      }) => {
         let matching = rows.filter(
            r =>
               r.escalationCount > args.where.escalationCount.gt &&
               r.status === args.where.status
         );
         if (args.cursor) {
            const index = matching.findIndex(r => r.id === args.cursor!.id);
            matching = matching.slice(index + (args.skip ?? 0));
         }
         return matching.slice(0, args.take);
      }
   );
}

describe('computeParticipationRate', () => {
   beforeEach(() => jest.clearAllMocks());

   it('returns null when the total voting weight is zero', async () => {
      await expect(computeParticipationRate('k', 'p', '0')).resolves.toBeNull();
      expect(aggregate).not.toHaveBeenCalled();
   });

   it('returns null for a non-numeric total', async () => {
      await expect(
         computeParticipationRate('k', 'p', 'abc')
      ).resolves.toBeNull();
      await expect(
         computeParticipationRate('k', 'p', 'Infinity')
      ).resolves.toBeNull();
      await expect(
         computeParticipationRate('k', 'p', '-5')
      ).resolves.toBeNull();
      expect(aggregate).not.toHaveBeenCalled();
   });

   it('returns the cast weight over the total', async () => {
      aggregate.mockResolvedValue({ _sum: { weight: '25' } });
      await expect(computeParticipationRate('k', 'p', '100')).resolves.toBe(
         0.25
      );
      expect(aggregate).toHaveBeenCalledWith({
         where: { keyId: 'k', proposalId: 'p' },
         _sum: { weight: true },
      });
   });

   it('returns zero when nobody has voted yet', async () => {
      aggregate.mockResolvedValue({ _sum: { weight: null } });
      await expect(computeParticipationRate('k', 'p', '100')).resolves.toBe(0);
   });
});

describe('getEscalatingProposals', () => {
   beforeEach(() => {
      jest.clearAllMocks();
      aggregate.mockResolvedValue({ _sum: { weight: '50' } });
   });

   it('returns only active proposals with an escalation count above zero', async () => {
      useTable([
         row(1),
         row(2, { escalationCount: 0 }),
         row(3, { status: 'closed' }),
         row(4, { escalationCount: 2 }),
      ]);
      const result = await getEscalatingProposals();
      expect(result.items.map(i => i.proposalId)).toEqual([
         'proposal-1',
         'proposal-4',
      ]);
      expect(result.has_more).toBe(false);
      expect(result.next_cursor).toBeNull();
      expect(findMany.mock.calls[0][0].where).toEqual({
         escalationCount: { gt: 0 },
         status: 'active',
      });
   });

   it('maps dates to ISO strings and adds the participation rate', async () => {
      useTable([row(1), row(2, { extendedDeadline: null, escalatedAt: null })]);
      const [first, second] = (await getEscalatingProposals()).items;
      expect(first).toMatchObject({
         keyId: 'key-1',
         proposalId: 'proposal-1',
         escalationCount: 1,
         maxEscalations: 3,
         originalDeadline: '2026-12-01T00:00:00.000Z',
         extendedDeadline: '2026-12-08T00:00:00.000Z',
         escalatedAt: '2026-12-02T00:00:00.000Z',
         participationRate: 0.5,
      });
      expect(second.extendedDeadline).toBeNull();
      expect(second.escalatedAt).toBeNull();
   });

   it('reports a null rate for a proposal with no voting weight', async () => {
      useTable([row(1, { totalVotingWeight: '0' })]);
      const [item] = (await getEscalatingProposals()).items;
      expect(item.participationRate).toBeNull();
   });

   it('pages with a cursor that round-trips to the next page', async () => {
      const total = ESCALATING_PROPOSALS_PAGE_SIZE + 5;
      useTable(Array.from({ length: total }, (_, i) => row(i + 1)));

      const first = await getEscalatingProposals();
      expect(first.items).toHaveLength(ESCALATING_PROPOSALS_PAGE_SIZE);
      expect(first.has_more).toBe(true);
      expect(first.next_cursor).toBe(first.items.length ? 'p020' : null);

      const second = await getEscalatingProposals(first.next_cursor!);
      expect(second.items.map(i => i.proposalId)).toEqual([
         'proposal-21',
         'proposal-22',
         'proposal-23',
         'proposal-24',
         'proposal-25',
      ]);
      expect(second.has_more).toBe(false);
      expect(second.next_cursor).toBeNull();
   });

   it('returns an empty page when nothing is escalating', async () => {
      useTable([row(1, { escalationCount: 0 }), row(2, { status: 'passed' })]);
      await expect(getEscalatingProposals()).resolves.toEqual({
         items: [],
         next_cursor: null,
         has_more: false,
      });
      expect(aggregate).not.toHaveBeenCalled();
   });
});
