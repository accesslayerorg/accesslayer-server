// src/modules/mentions/mentions.service.ts
import { prisma } from "../../utils/prisma.utils";
import { parseMentions, MAX_MENTIONS, TooManyMentionsError } from "../../utils/mentions";

export type MentionSourceType = "comment" | "announcement";

export class MentionService {
  async record(sourceType: MentionSourceType, sourceId: string, text: string) {
    const handles = parseMentions(text);
    if (handles.length === 0) return [];
    if (handles.length > MAX_MENTIONS) throw new TooManyMentionsError();

    const users = await prisma.user.findMany({
      where: { email: { in: handles } },
      select: { id: true, email: true },
    });
    const byHandle = new Map(users.map(u => [u.email.toLowerCase(), u.id]));
    const rows = handles
      .filter(h => byHandle.has(h))
      .map(h => ({
        sourceType,
        sourceId,
        handle: h,
        mentionedUserId: byHandle.get(h)!,
      }));
    if (rows.length === 0) return [];

    await prisma.$transaction([
      prisma.mention.deleteMany({ where: { sourceType, sourceId } }),
      prisma.mention.createMany({ data: rows, skipDuplicates: true }),
    ]);
    return rows;
  }

  async listForUser(userId: string, cursor?: string, limit = 20) {
    const take = Math.min(limit, 50);
    const items = await prisma.mention.findMany({
      where: { mentionedUserId: userId, readAt: null },
      orderBy: { createdAt: "desc" },
      take: take + 1,
      ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
    });
    const hasMore = items.length > take;
    const page = hasMore ? items.slice(0, take) : items;
    return {
      data: page,
      nextCursor: hasMore ? page[page.length - 1].id : null,
    };
  }
}

export const mentionService = new MentionService();
