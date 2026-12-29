import { prisma } from '../../utils/prisma.utils';
import { MentionService, TooManyMentionsError } from './mention.service';

jest.mock('../../utils/prisma.utils', () => ({
   prisma: {
      creatorProfile: { findMany: jest.fn() },
      mention: {
         findMany: jest.fn(),
         deleteMany: jest.fn(),
         createMany: jest.fn(),
      },
      $transaction: jest.fn(async (operations: unknown[]) => Promise.all(operations)),
   },
}));

const mp = prisma as any;

const profile = (handle: string, userId: string) => ({ handle, user: { id: userId } });

describe('MentionService.record', () => {
   beforeEach(() => {
      jest.clearAllMocks();
      mp.mention.findMany.mockResolvedValue([]);
      mp.mention.deleteMany.mockResolvedValue({ count: 0 });
      mp.mention.createMany.mockResolvedValue({ count: 0 });
   });

   it('creates a mention for each handle that belongs to a user', async () => {
      mp.creatorProfile.findMany.mockResolvedValue([
         profile('alice', 'user-a'),
         profile('bob', 'user-b'),
      ]);

      await MentionService.record('comment', 'c1', 'hi @alice and @bob');

      expect(mp.mention.createMany).toHaveBeenCalledWith({
         data: [
            {
               sourceType: 'comment',
               sourceId: 'c1',
               handle: 'alice',
               mentionedUserId: 'user-a',
            },
            {
               sourceType: 'comment',
               sourceId: 'c1',
               handle: 'bob',
               mentionedUserId: 'user-b',
            },
         ],
         skipDuplicates: true,
      });
   });

   it('looks handles up case-insensitively', async () => {
      mp.creatorProfile.findMany.mockResolvedValue([profile('Alice', 'user-a')]);

      await MentionService.record('comment', 'c1', '@alice');

      expect(mp.creatorProfile.findMany.mock.calls[0][0].where.OR).toEqual([
         { handle: { equals: 'alice', mode: 'insensitive' } },
      ]);
      expect(mp.mention.createMany.mock.calls[0][0].data[0].handle).toBe('alice');
   });

   it('ignores handles that belong to no user', async () => {
      mp.creatorProfile.findMany.mockResolvedValue([profile('alice', 'user-a')]);

      await MentionService.record('comment', 'c1', '@alice @ghost');

      const created = mp.mention.createMany.mock.calls[0][0].data;
      expect(created.map((row: any) => row.handle)).toEqual(['alice']);
   });

   it('ignores a profile that has no linked user', async () => {
      mp.creatorProfile.findMany.mockResolvedValue([{ handle: 'alice', user: null }]);

      await MentionService.record('comment', 'c1', '@alice');

      expect(mp.$transaction).not.toHaveBeenCalled();
   });

   it('ignores mentions inside code spans without querying users', async () => {
      await MentionService.record('comment', 'c1', 'use `@alice` here');

      expect(mp.creatorProfile.findMany).not.toHaveBeenCalled();
      expect(mp.$transaction).not.toHaveBeenCalled();
   });

   it('rejects more than 10 distinct mentions before writing anything', async () => {
      const text = Array.from({ length: 11 }, (_, index) => `@user${index}x`).join(' ');

      await expect(MentionService.record('comment', 'c1', text)).rejects.toBeInstanceOf(
         TooManyMentionsError
      );
      expect(mp.creatorProfile.findMany).not.toHaveBeenCalled();
      expect(mp.$transaction).not.toHaveBeenCalled();
   });

   it('allows exactly 10 mentions, and repeats of one handle count once', async () => {
      const ten = Array.from({ length: 10 }, (_, index) => `@user${index}x`).join(' ');
      mp.creatorProfile.findMany.mockResolvedValue([]);

      await expect(MentionService.record('comment', 'c1', ten)).resolves.toBeUndefined();
      await expect(
         MentionService.record('comment', 'c2', `${ten} @user0x @user0x`)
      ).resolves.toBeUndefined();
   });

   it('replaces prior mentions on edit without creating duplicates', async () => {
      mp.mention.findMany.mockResolvedValue([
         { id: 'm-alice', handle: 'alice' },
         { id: 'm-bob', handle: 'bob' },
      ]);
      mp.creatorProfile.findMany.mockResolvedValue([
         profile('bob', 'user-b'),
         profile('carol', 'user-c'),
      ]);

      await MentionService.record('announcement', 'a1', 'now @bob and @carol');

      expect(mp.mention.deleteMany).toHaveBeenCalledWith({ where: { id: { in: ['m-alice'] } } });
      expect(mp.mention.createMany).toHaveBeenCalledWith({
         data: [
            {
               sourceType: 'announcement',
               sourceId: 'a1',
               handle: 'carol',
               mentionedUserId: 'user-c',
            },
         ],
         skipDuplicates: true,
      });
   });

   it('writes nothing when an edit leaves the mentions unchanged', async () => {
      mp.mention.findMany.mockResolvedValue([{ id: 'm-alice', handle: 'alice' }]);
      mp.creatorProfile.findMany.mockResolvedValue([profile('alice', 'user-a')]);

      await MentionService.record('announcement', 'a1', 'edited text for @alice');

      expect(mp.$transaction).not.toHaveBeenCalled();
   });

   it('removes every mention when an edit drops them all', async () => {
      mp.mention.findMany.mockResolvedValue([{ id: 'm-alice', handle: 'alice' }]);

      await MentionService.record('announcement', 'a1', 'no mentions any more');

      expect(mp.mention.deleteMany).toHaveBeenCalledWith({ where: { id: { in: ['m-alice'] } } });
      expect(mp.mention.createMany).toHaveBeenCalledWith({ data: [], skipDuplicates: true });
   });
});
