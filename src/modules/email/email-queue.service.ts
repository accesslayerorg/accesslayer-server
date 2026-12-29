// src/modules/email/email-queue.service.ts
// Persistent outgoing email queue service (#1447).
//
// Complexity summary:
// - enqueueEmail:         O(1) time & O(1) space (single indexed upsert on idempotencyKey)
// - claimDueEmails:       O(batchSize * log N) via composite index (status, nextAttemptAt)
//                         and FOR UPDATE SKIP LOCKED; O(batchSize) memory
// - recordEmailOutcome:   O(1) time & O(1) space (single PK update)
// - listEmailMessages:    O(limit) time & O(limit) space (cursor pagination, capped at MAX_PAGE_SIZE)
// - replayFailedEmail:    O(1) time & O(1) space (single PK lookup + conditional update)

import { envConfig } from '../../config';
import {
   DEFAULT_PAGE_SIZE,
   MAX_PAGE_SIZE,
   MIN_PAGE_SIZE,
} from '../../constants/pagination.constants';
import { logger } from '../../utils/logger.utils';
import { prisma } from '../../utils/prisma.utils';
import { computeRetryDelay } from '../../utils/retry-delay.utils';
import { generateSecureId } from '../../utils/secure-id.utils';
import type {
   EmailDeliveryStatusValue,
   ListEmailsQuery,
} from './email-queue.schemas';

const MAX_ERROR_LENGTH = 1000;

export interface EnqueueEmailInput {
   to: string;
   subject: string;
   text?: string;
   html?: string;
   attachments?: unknown[];
   idempotencyKey?: string;
   maxAttempts?: number;
}

export interface EmailMessageRecord {
   id: string;
   idempotencyKey: string;
   to: string;
   subject: string;
   text: string | null;
   html: string | null;
   attachments: unknown | null;
   status: EmailDeliveryStatusValue;
   attempts: number;
   maxAttempts: number;
   nextAttemptAt: Date;
   lastError: string | null;
   providerMessageId: string | null;
   sentAt: Date | null;
   createdAt: Date;
   updatedAt: Date;
}

export class EmailQueueNotFoundError extends Error {
   constructor(id: string) {
      super(`Email message not found: ${id}`);
      this.name = 'EmailQueueNotFoundError';
   }
}

export class EmailQueueReplayStateError extends Error {
   constructor(id: string, status: string) {
      super(
         `Email message ${id} cannot be replayed while status is ${status}; only FAILED messages can be replayed`
      );
      this.name = 'EmailQueueReplayStateError';
   }
}

export function truncateEmailError(error: unknown): string {
   const raw = error instanceof Error ? error.message : String(error);
   return raw.length > MAX_ERROR_LENGTH
      ? `${raw.slice(0, MAX_ERROR_LENGTH)}…`
      : raw;
}

export interface EnqueueEmailResult {
   record: EmailMessageRecord;
   deduplicated: boolean;
}

/**
 * Persist an outgoing email before delivery. If a row with the same
 * idempotencyKey already exists, no duplicate row is created.
 */
export async function enqueueEmail(
   input: EnqueueEmailInput
): Promise<EnqueueEmailResult> {
   const idempotencyKey =
      input.idempotencyKey?.trim() || generateSecureId('mail');
   const maxAttempts = Math.max(
      1,
      input.maxAttempts ?? envConfig.EMAIL_QUEUE_MAX_ATTEMPTS
   );

   const existing = await prisma.emailMessage.findUnique({
      where: { idempotencyKey },
   });
   if (existing) {
      return { record: existing as EmailMessageRecord, deduplicated: true };
   }

   try {
      const record = await prisma.emailMessage.create({
         data: {
            idempotencyKey,
            to: input.to,
            subject: input.subject,
            text: input.text ?? null,
            html: input.html ?? null,
            attachments:
               input.attachments && input.attachments.length > 0
                  ? (input.attachments as any)
                  : undefined,
            status: 'PENDING',
            attempts: 0,
            maxAttempts,
            nextAttemptAt: new Date(),
         },
      });
      return { record: record as EmailMessageRecord, deduplicated: false };
   } catch (error: any) {
      // Concurrent enqueue with identical idempotencyKey hits unique constraint P2002.
      if (error?.code === 'P2002') {
         const raced = await prisma.emailMessage.findUnique({
            where: { idempotencyKey },
         });
         if (raced) {
            return { record: raced as EmailMessageRecord, deduplicated: true };
         }
      }
      throw error;
   }
}

/**
 * Atomically claim up to `batchSize` ready PENDING messages using the canonical
 * PostgreSQL CTE + FOR UPDATE SKIP LOCKED pattern so concurrent worker
 * instances never process or double-claim the same row.
 */
export async function claimDueEmails(
   batchSize: number = envConfig.EMAIL_QUEUE_BATCH_SIZE
): Promise<EmailMessageRecord[]> {
   const safeBatchSize = Math.min(
      MAX_PAGE_SIZE,
      Math.max(MIN_PAGE_SIZE, Math.floor(batchSize))
   );

   const claimed = await prisma.$queryRaw<EmailMessageRecord[]>`
      WITH next_emails AS (
         SELECT "id"
         FROM "email_messages"
         WHERE "status" = 'PENDING'::"EmailDeliveryStatus"
           AND "nextAttemptAt" <= NOW()
         ORDER BY "nextAttemptAt" ASC
         LIMIT ${safeBatchSize}
         FOR UPDATE SKIP LOCKED
      )
      UPDATE "email_messages" AS em
      SET "status" = 'PROCESSING'::"EmailDeliveryStatus",
          "updatedAt" = NOW()
      FROM next_emails
      WHERE em."id" = next_emails."id"
      RETURNING
         em."id",
         em."idempotencyKey",
         em."to",
         em."subject",
         em."text",
         em."html",
         em."attachments",
         em."status",
         em."attempts",
         em."maxAttempts",
         em."nextAttemptAt",
         em."lastError",
         em."providerMessageId",
         em."sentAt",
         em."createdAt",
         em."updatedAt"
   `;

   return claimed;
}

/**
 * Reclaim rows stuck in PROCESSING after a worker crash or forced restart.
 * Rows that have already hit maxAttempts are moved to FAILED; otherwise they
 * are returned to PENDING for immediate retry.
 */
export async function reclaimStaleProcessingEmails(
   staleAfterMs = 5 * 60 * 1000
): Promise<{ requeued: number; failed: number }> {
   const cutoff = new Date(Date.now() - Math.max(60_000, staleAfterMs));

   const [requeued, failed] = await Promise.all([
      prisma.$executeRaw`
         UPDATE "email_messages"
         SET "status" = 'PENDING'::"EmailDeliveryStatus",
             "attempts" = "attempts" + 1,
             "nextAttemptAt" = NOW(),
             "lastError" = 'Worker crashed or timed out while processing; reclaimed for retry',
             "updatedAt" = NOW()
         WHERE "status" = 'PROCESSING'::"EmailDeliveryStatus"
           AND "updatedAt" < ${cutoff}
           AND "attempts" + 1 < "maxAttempts"
      `,
      prisma.$executeRaw`
         UPDATE "email_messages"
         SET "status" = 'FAILED'::"EmailDeliveryStatus",
             "attempts" = "attempts" + 1,
             "lastError" = 'Worker crashed or timed out while processing; retry limit exhausted',
             "updatedAt" = NOW()
         WHERE "status" = 'PROCESSING'::"EmailDeliveryStatus"
           AND "updatedAt" < ${cutoff}
           AND "attempts" + 1 >= "maxAttempts"
      `,
   ]);

   return { requeued: Number(requeued), failed: Number(failed) };
}

export async function markEmailSent(
   id: string,
   attempts: number,
   providerMessageId?: string,
   now: Date = new Date()
): Promise<void> {
   await prisma.emailMessage.update({
      where: { id },
      data: {
         status: 'SENT',
         attempts,
         providerMessageId: providerMessageId ?? null,
         sentAt: now,
         lastError: null,
      },
   });
}

export async function markEmailFailure(
   message: Pick<EmailMessageRecord, 'id' | 'attempts' | 'maxAttempts'>,
   error: unknown,
   options?: {
      baseMs?: number;
      maxMs?: number;
      now?: Date;
   }
): Promise<{ status: 'PENDING' | 'FAILED'; attempts: number; nextAttemptAt: Date | null }> {
   const nextAttempt = message.attempts + 1;
   const lastError = truncateEmailError(error);
   const now = options?.now ?? new Date();

   if (nextAttempt >= message.maxAttempts) {
      await prisma.emailMessage.update({
         where: { id: message.id },
         data: {
            status: 'FAILED',
            attempts: nextAttempt,
            lastError,
         },
      });
      logger.error(
         { emailId: message.id, attempts: nextAttempt, lastError },
         'Email delivery exhausted retry limit and marked FAILED'
      );
      return { status: 'FAILED', attempts: nextAttempt, nextAttemptAt: null };
   }

   const delayMs = computeRetryDelay(
      message.attempts,
      options?.baseMs ?? envConfig.EMAIL_QUEUE_RETRY_BASE_MS,
      options?.maxMs ?? envConfig.EMAIL_QUEUE_RETRY_MAX_MS
   );
   const nextAttemptAt = new Date(now.getTime() + delayMs);

   await prisma.emailMessage.update({
      where: { id: message.id },
      data: {
         status: 'PENDING',
         attempts: nextAttempt,
         nextAttemptAt,
         lastError,
      },
   });

   logger.warn(
      {
         emailId: message.id,
         attempts: nextAttempt,
         maxAttempts: message.maxAttempts,
         nextAttemptAt: nextAttemptAt.toISOString(),
         lastError,
      },
      'Email delivery failed; scheduled retry with backoff'
   );

   return { status: 'PENDING', attempts: nextAttempt, nextAttemptAt };
}

/**
 * Bounded cursor-paginated listing for admin visibility (e.g. exhausted FAILED emails).
 */
export async function listEmailMessages(query: Partial<ListEmailsQuery>) {
   const limit = Math.min(
      MAX_PAGE_SIZE,
      Math.max(MIN_PAGE_SIZE, Math.floor(query.limit ?? DEFAULT_PAGE_SIZE))
   );
   const take = limit + 1;
   const where = query.status ? { status: query.status } : {};

   const rows = await prisma.emailMessage.findMany({
      where,
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      take,
      ...(query.cursor ? { cursor: { id: query.cursor }, skip: 1 } : {}),
      select: {
         id: true,
         idempotencyKey: true,
         to: true,
         subject: true,
         status: true,
         attempts: true,
         maxAttempts: true,
         nextAttemptAt: true,
         lastError: true,
         providerMessageId: true,
         sentAt: true,
         createdAt: true,
         updatedAt: true,
      },
   });

   const hasMore = rows.length > limit;
   const items = hasMore ? rows.slice(0, limit) : rows;
   const nextCursor =
      hasMore && items.length > 0 ? items[items.length - 1].id : null;

   return {
      items,
      hasMore,
      nextCursor,
   };
}

export interface ReplayFailedEmailResult {
   record: EmailMessageRecord;
   previousAttempts: number;
   previousError: string | null;
}

/**
 * Reset an exhausted FAILED email message back to PENDING for immediate retry.
 * Audit logging is performed by the caller (e.g. admin-emails.routes.ts) to
 * keep the email module free of dependencies on the admin module.
 */
export async function replayFailedEmail(
   id: string
): Promise<ReplayFailedEmailResult> {
   const existing = await prisma.emailMessage.findUnique({
      where: { id },
   });

   if (!existing) {
      throw new EmailQueueNotFoundError(id);
   }

   if (existing.status !== 'FAILED') {
      throw new EmailQueueReplayStateError(id, existing.status);
   }

   const updated = await prisma.emailMessage.update({
      where: { id },
      data: {
         status: 'PENDING',
         attempts: 0,
         nextAttemptAt: new Date(),
         lastError: null,
      },
   });

   return {
      record: updated as EmailMessageRecord,
      previousAttempts: existing.attempts,
      previousError: existing.lastError,
   };
}
