// src/workers/email-queue.worker.test.ts
jest.mock('../config', () => ({
   envConfig: {
      EMAIL_QUEUE_ENABLED: false,
      EMAIL_QUEUE_POLL_INTERVAL_MS: 5000,
      EMAIL_QUEUE_BATCH_SIZE: 10,
      EMAIL_QUEUE_RETRY_BASE_MS: 1000,
      EMAIL_QUEUE_RETRY_MAX_MS: 60_000,
   },
}));

jest.mock('../utils/logger.utils', () => ({
   logger: { info: jest.fn(), warn: jest.fn(), error: jest.fn() },
}));

jest.mock('../modules/email/email-queue.service', () => ({
   claimDueEmails: jest.fn(),
   markEmailSent: jest.fn(),
   markEmailFailure: jest.fn(),
}));

jest.mock('../utils/mail.utils', () => ({
   sendMailDirect: jest.fn(),
}));

import type { EmailMessageRecord } from '../modules/email/email-queue.service';
import { processEmailQueueBatch } from './email-queue.worker';

function makeRecord(overrides: Partial<EmailMessageRecord> = {}): EmailMessageRecord {
   return {
      id: 'em_1',
      idempotencyKey: 'idem_1',
      to: 'user@example.com',
      subject: 'Test',
      text: 'Hello',
      html: '<p>Hello</p>',
      attachments: null,
      status: 'PROCESSING',
      attempts: 0,
      maxAttempts: 3,
      nextAttemptAt: new Date(),
      lastError: null,
      providerMessageId: null,
      sentAt: null,
      createdAt: new Date(),
      updatedAt: new Date(),
      ...overrides,
   };
}

describe('email-queue.worker (#1447)', () => {
   it('handles success, retry, and exhaustion in one batch without dropping messages', async () => {
      const okMsg = makeRecord({ id: 'em_ok', attempts: 0, maxAttempts: 3 });
      const retryMsg = makeRecord({ id: 'em_retry', attempts: 0, maxAttempts: 3 });
      const failMsg = makeRecord({ id: 'em_exhaust', attempts: 2, maxAttempts: 3 });

      const send = jest
         .fn()
         .mockResolvedValueOnce({ ok: true, messageId: 'msg-1' })
         .mockResolvedValueOnce({ ok: false, error: 'temporary outage' })
         .mockRejectedValueOnce(new Error('network down'));

      const markSent = jest.fn().mockResolvedValue(undefined);
      const markFailure = jest
         .fn()
         .mockResolvedValueOnce({ status: 'PENDING' })
         .mockResolvedValueOnce({ status: 'FAILED' });

      const res = await processEmailQueueBatch({
         claim: async () => [okMsg, retryMsg, failMsg],
         send,
         markSent,
         markFailure,
         batchSize: 10,
         retryBaseMs: 1000,
         retryMaxMs: 60_000,
         now: () => new Date('2026-12-24T12:00:00Z'),
      });

      expect(res).toEqual({ claimed: 3, sent: 1, retried: 1, exhausted: 1 });
      expect(markSent).toHaveBeenCalledWith(
         'em_ok',
         1,
         'msg-1',
         new Date('2026-12-24T12:00:00Z')
      );
      expect(markFailure).toHaveBeenNthCalledWith(
         1,
         retryMsg,
         'temporary outage',
         expect.any(Object)
      );
      expect(markFailure).toHaveBeenNthCalledWith(
         2,
         failMsg,
         expect.any(Error),
         expect.any(Object)
      );
   });
});
