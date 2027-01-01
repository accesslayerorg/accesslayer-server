import { prisma } from '../../utils/prisma.utils';
import { InvalidMentionCursorError, listUnreadMentions } from './mention-list.service';

jest.mock('../../utils/prisma.utils', () => ({
   prisma: { mention: { findMany: jest.fn() } },
}));

jest.mock('../../utils/cursor.utils', () => ({
   encodeCursor: (payload: unknown) =>
      Buffer.from(JSON.stringify(payload)).toString('base64url'),
   decodeCursor: (cursor: string) =>
      JSON.parse(Buffer.from(cursor, 'base64url').toString('utf8')),
}));

const mp = prisma as any;

const row = (id: string, iso: string) => ({
   id,
   sourceType: 'comment',
   sourceId: `source-${id}`,
   handle: 'alice',
   mentionedUserId: 'user-1',
   readAt: null,
   createdAt: new Date(iso),
});

describe('listUnreadMentions', () => {
   beforeEach(() => jest.clearAllMocks());

   it("only reads the signed-in user's unread mentions", async () => {
      mp.mention.findMany.mockResolvedValue([]);

      await listUnreadMentions('user-1', 20);

      const query = mp.mention.findMany.mock.calls[0][0];
      expect(query.where.mentionedUserId).toBe('user-1');
      expect(query.where.readAt).toBeNull();
   });

   it('returns source references with each mention', async () => {
      mp.mention.findMany.mockResolvedValue([row('m1', '2026-12-01T10:00:00.000Z')]);

      const result = await listUnreadMentions('user-1', 20);

      expect(result.data).toEqual([
         {
            id: 'm1',
            sourceType: 'comment',
            sourceId: 'source-m1',
            handle: 'alice',
            createdAt: '2026-12-01T10:00:00.000Z',
         },
      ]);
      expect(result.pagination).toEqual({ hasMore: false, nextCursor: null });
   });

   it('pages with a cursor that continues after the last row', async () => {
      mp.mention.findMany.mockResolvedValueOnce([
         row('m3', '2026-12-03T10:00:00.000Z'),
         row('m2', '2026-12-02T10:00:00.000Z'),
         row('m1', '2026-12-01T10:00:00.000Z'),
      ]);

      const first = await listUnreadMentions('user-1', 2);

      expect(first.data.map(item => item.id)).toEqual(['m3', 'm2']);
      expect(first.pagination.hasMore).toBe(true);
      expect(first.pagination.nextCursor).not.toBeNull();

      mp.mention.findMany.mockResolvedValueOnce([row('m1', '2026-12-01T10:00:00.000Z')]);
      await listUnreadMentions('user-1', 2, first.pagination.nextCursor as string);

      const query = mp.mention.findMany.mock.calls[1][0];
      expect(query.where.mentionedUserId).toBe('user-1');
      expect(query.where.OR).toEqual([
         { createdAt: { lt: new Date('2026-12-02T10:00:00.000Z') } },
         { createdAt: new Date('2026-12-02T10:00:00.000Z'), id: { lt: 'm2' } },
      ]);
   });

   it('rejects a cursor with the wrong shape', async () => {
      const bad = Buffer.from(JSON.stringify({ nope: true })).toString('base64url');

      await expect(listUnreadMentions('user-1', 20, bad)).rejects.toBeInstanceOf(
         InvalidMentionCursorError
      );
      expect(mp.mention.findMany).not.toHaveBeenCalled();
   });
});
