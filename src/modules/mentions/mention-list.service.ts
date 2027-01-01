// src/modules/mentions/mention-list.service.ts
// Reads a user's unread mentions (#1244).

import { prisma } from '../../utils/prisma.utils';
import { decodeCursor, encodeCursor } from '../../utils/cursor.utils';
import type { CursorPaginatedResult } from '../../types/cursor.types';

export interface MentionItem {
   id: string;
   sourceType: string;
   sourceId: string;
   handle: string;
   createdAt: string;
}

/** Thrown when a cursor decodes but does not have the shape this endpoint issues. */
export class InvalidMentionCursorError extends Error {
   constructor() {
      super('Invalid mentions cursor');
      this.name = 'InvalidMentionCursorError';
   }
}

interface MentionCursor {
   createdAt: string;
   id: string;
}

function readCursor(cursor: string): { createdAt: Date; id: string } {
   const payload = decodeCursor<Partial<MentionCursor>>(cursor);
   if (
      !payload ||
      typeof payload.createdAt !== 'string' ||
      typeof payload.id !== 'string' ||
      Number.isNaN(Date.parse(payload.createdAt))
   ) {
      throw new InvalidMentionCursorError();
   }
   return { createdAt: new Date(payload.createdAt), id: payload.id };
}

/**
 * One page of the unread mentions of `userId`, newest first. The query is always scoped to
 * `userId`, so a user can never read someone else's mentions.
 */
export async function listUnreadMentions(
   userId: string,
   limit: number,
   cursor?: string
): Promise<CursorPaginatedResult<MentionItem>> {
   const after = cursor ? readCursor(cursor) : null;

   const rows = await prisma.mention.findMany({
      where: {
         mentionedUserId: userId,
         readAt: null,
         ...(after
            ? {
                 OR: [
                    { createdAt: { lt: after.createdAt } },
                    { createdAt: after.createdAt, id: { lt: after.id } },
                 ],
              }
            : {}),
      },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      take: limit + 1,
   });

   const hasMore = rows.length > limit;
   const page = hasMore ? rows.slice(0, limit) : rows;
   const last = page[page.length - 1];

   return {
      data: page.map(row => ({
         id: row.id,
         sourceType: row.sourceType,
         sourceId: row.sourceId,
         handle: row.handle,
         createdAt: row.createdAt.toISOString(),
      })),
      pagination: {
         hasMore,
         nextCursor:
            hasMore && last
               ? encodeCursor<MentionCursor>({
                    createdAt: last.createdAt.toISOString(),
                    id: last.id,
                 })
               : null,
      },
   };
}
