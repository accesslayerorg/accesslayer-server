// src/modules/email/email-queue.service.test.ts
jest.mock('../../config', () => ({
   envConfig: {
      EMAIL_QUEUE_MAX_ATTEMPTS: 3,
      EMAIL_QUEUE_BATCH_SIZE: 10,
      EMAIL_QUEUE_RETRY_BASE_MS: 1000,
      EMAIL_QUEUE_RETRY_MAX_MS: 60_000,
   },
}));

jest.mock('../../utils/logger.utils', () => ({
   logger: { info: jest.fn(), warn: jest.fn(), error: jest.fn() },
}));

jest.mock('../../utils/prisma.utils', () => ({
   prisma: {
      emailMessage: {
         findUnique: jest.fn(),
         create: jest.fn(),
         update: jest.fn(),
         findMany: jest.fn(),
      },
      $queryRaw: jest.fn(),
      $executeRaw: jest.fn(),
   },
}));

import { prisma } from '../../utils/prisma.utils';
import {
   EmailQueueNotFoundError,
   EmailQueueReplayStateError,
   enqueueEmail,
   listEmailMessages,
   markEmailFailure,
   markEmailSent,
   replayFailedEmail,
} from './email-queue.service';

const mockEmail = prisma.emailMessage as unknown as {
   findUnique: jest.Mock;
   create: jest.Mock;
   update: jest.Mock;
   findMany: jest.Mock;
};

describe('email-queue.service (#1447)', () => {
   beforeEach(() => {
      jest.clearAllMocks();
   });

   it('persists new outgoing email with PENDING status', async () => {
      mockEmail.findUnique.mockResolvedValueOnce(null);
      mockEmail.create.mockImplementationOnce(async ({ data }: any) => ({
         id: 'em_1',
         ...data,
         lastError: null,
         providerMessageId: null,
         sentAt: null,
         createdAt: new Date(),
         updatedAt: new Date(),
      }));

      const res = await enqueueEmail({
         to: 'alice@example.com',
         subject: 'Hello',
         text: 'Body',
         idempotencyKey: 'welcome-alice',
      });

      expect(res.deduplicated).toBe(false);
      expect(res.record.status).toBe('PENDING');
      expect(res.record.idempotencyKey).toBe('welcome-alice');
      expect(mockEmail.create).toHaveBeenCalledTimes(1);
   });

   it('prevents duplicate rows for the same idempotencyKey', async () => {
      mockEmail.findUnique.mockResolvedValueOnce({
         id: 'em_existing',
         idempotencyKey: 'welcome-alice',
         status: 'SENT',
      });

      const res = await enqueueEmail({
         to: 'alice@example.com',
         subject: 'Hello',
         idempotencyKey: 'welcome-alice',
      });

      expect(res.deduplicated).toBe(true);
      expect(res.record.id).toBe('em_existing');
      expect(mockEmail.create).not.toHaveBeenCalled();
   });

   it('handles concurrent P2002 race on idempotencyKey gracefully', async () => {
      mockEmail.findUnique
         .mockResolvedValueOnce(null)
         .mockResolvedValueOnce({
            id: 'em_raced',
            idempotencyKey: 'race-key',
            status: 'PENDING',
         });
      mockEmail.create.mockRejectedValueOnce({ code: 'P2002' });

      const res = await enqueueEmail({
         to: 'bob@example.com',
         subject: 'Race',
         idempotencyKey: 'race-key',
      });

      expect(res.deduplicated).toBe(true);
      expect(res.record.id).toBe('em_raced');
   });

   it('marks delivery SENT with provider message id', async () => {
      const now = new Date('2026-12-24T12:00:00Z');
      await markEmailSent('em_1', 1, 'smtp-123', now);

      expect(mockEmail.update).toHaveBeenCalledWith({
         where: { id: 'em_1' },
         data: {
            status: 'SENT',
            attempts: 1,
            providerMessageId: 'smtp-123',
            sentAt: now,
            lastError: null,
         },
      });
   });

   it('schedules exponential backoff retry before retry limit is reached', async () => {
      const now = new Date('2026-12-24T12:00:00Z');
      const result = await markEmailFailure(
         { id: 'em_1', attempts: 0, maxAttempts: 3 },
         new Error('SMTP timeout'),
         { baseMs: 1000, maxMs: 60_000, now }
      );

      expect(result.status).toBe('PENDING');
      expect(result.attempts).toBe(1);
      expect(result.nextAttemptAt).not.toBeNull();
      expect(result.nextAttemptAt!.getTime()).toBeGreaterThanOrEqual(
         now.getTime() + 1000
      );
      expect(mockEmail.update).toHaveBeenCalledWith(
         expect.objectContaining({
            where: { id: 'em_1' },
            data: expect.objectContaining({
               status: 'PENDING',
               attempts: 1,
               lastError: 'SMTP timeout',
            }),
         })
      );
   });

   it('stops retrying and marks FAILED when maxAttempts is reached', async () => {
      const result = await markEmailFailure(
         { id: 'em_1', attempts: 2, maxAttempts: 3 },
         new Error('Provider outage')
      );

      expect(result.status).toBe('FAILED');
      expect(result.attempts).toBe(3);
      expect(result.nextAttemptAt).toBeNull();
      expect(mockEmail.update).toHaveBeenCalledWith({
         where: { id: 'em_1' },
         data: {
            status: 'FAILED',
            attempts: 3,
            lastError: 'Provider outage',
         },
      });
   });

   it('clamps listEmailMessages page size to MAX_PAGE_SIZE (100)', async () => {
      mockEmail.findMany.mockResolvedValueOnce([]);
      await listEmailMessages({ status: 'FAILED', limit: 9999 });

      expect(mockEmail.findMany).toHaveBeenCalledWith(
         expect.objectContaining({
            where: { status: 'FAILED' },
            take: 101,
         })
      );
   });

   it('replays a FAILED message and returns previous failure context for auditing', async () => {
      mockEmail.findUnique.mockResolvedValueOnce({
         id: 'em_failed',
         idempotencyKey: 'key-1',
         to: 'ops@example.com',
         status: 'FAILED',
         attempts: 3,
         lastError: '503 Service Unavailable',
      });
      mockEmail.update.mockResolvedValueOnce({
         id: 'em_failed',
         status: 'PENDING',
         attempts: 0,
      });

      const replayed = await replayFailedEmail('em_failed');
      expect(replayed.record.status).toBe('PENDING');
      expect(replayed.previousAttempts).toBe(3);
      expect(replayed.previousError).toBe('503 Service Unavailable');
   });

   it('rejects replay for missing or non-FAILED messages', async () => {
      mockEmail.findUnique.mockResolvedValueOnce(null);
      await expect(replayFailedEmail('missing')).rejects.toThrow(
         EmailQueueNotFoundError
      );

      mockEmail.findUnique.mockResolvedValueOnce({
         id: 'em_sent',
         status: 'SENT',
      });
      await expect(replayFailedEmail('em_sent')).rejects.toThrow(
         EmailQueueReplayStateError
      );
   });
});
