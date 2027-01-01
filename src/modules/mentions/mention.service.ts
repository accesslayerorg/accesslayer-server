// src/modules/mentions/mention.service.ts
// Records @handle mentions for comments and announcements (#1244).

import { prisma } from '../../utils/prisma.utils';
import { MAX_MENTIONS_PER_POST, parseMentions } from '../../utils/mentions';

export type MentionSourceType = 'comment' | 'announcement';

/** Thrown when one post mentions more than MAX_MENTIONS_PER_POST distinct handles. */
export class TooManyMentionsError extends Error {
   public readonly statusCode: number = 400;
   constructor() {
      super('TOO_MANY_MENTIONS');
      this.name = 'TooManyMentionsError';
   }
}

/** Maps lower-cased handles to the account id of the user who owns them. Unknown handles are absent. */
async function resolveHandles(handles: string[]): Promise<Map<string, string>> {
   const resolved = new Map<string, string>();
   if (handles.length === 0) return resolved;

   const profiles = await prisma.creatorProfile.findMany({
      where: {
         OR: handles.map(handle => ({
            handle: { equals: handle, mode: 'insensitive' as const },
         })),
      },
      select: { handle: true, user: { select: { id: true } } },
      take: handles.length,
   });

   for (const profile of profiles) {
      const userId = profile.user?.id;
      if (userId) resolved.set(profile.handle.toLowerCase(), userId);
   }
   return resolved;
}

/**
 * Makes the stored mentions of one post match its text.
 *
 * Handles that belong to no user are ignored. Calling it again with edited text adds the new
 * mentions and removes the ones that are gone, and leaves untouched mentions (and whether the user
 * has read them) alone, so an edit never produces duplicates. Throws TooManyMentionsError, before
 * any write, when the text mentions more than MAX_MENTIONS_PER_POST distinct handles.
 */
export async function recordMentions(
   sourceType: MentionSourceType,
   sourceId: string,
   text: string
): Promise<void> {
   const handles = parseMentions(text);
   if (handles.length > MAX_MENTIONS_PER_POST) {
      throw new TooManyMentionsError();
   }

   const resolved = await resolveHandles(handles);
   const existing = await prisma.mention.findMany({
      where: { sourceType, sourceId },
      select: { id: true, handle: true },
      take: MAX_MENTIONS_PER_POST,
   });

   const existingHandles = new Set(existing.map(mention => mention.handle));
   const staleIds = existing
      .filter(mention => !resolved.has(mention.handle))
      .map(mention => mention.id);
   const additions = Array.from(resolved.entries())
      .filter(([handle]) => !existingHandles.has(handle))
      .map(([handle, mentionedUserId]) => ({
         sourceType,
         sourceId,
         handle,
         mentionedUserId,
      }));

   if (staleIds.length === 0 && additions.length === 0) return;

   await prisma.$transaction([
      prisma.mention.deleteMany({ where: { id: { in: staleIds } } }),
      prisma.mention.createMany({ data: additions, skipDuplicates: true }),
   ]);
}

export const MentionService = {
   record: recordMentions,
};
