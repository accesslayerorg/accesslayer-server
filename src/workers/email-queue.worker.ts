// src/workers/email-queue.worker.ts
// Background worker draining the persistent email_messages queue (#1447).
//
// Complexity:
// - Per poll cycle: O(batchSize) memory and O(batchSize) sequential provider calls.
// - Releases DB row locks immediately after atomic claim so provider outages
//   never tie up database connections.

import { envConfig } from '../config';
import { logger } from '../utils/logger.utils';
import { sendMailDirect, type DirectSendResult } from '../utils/mail.utils';
import {
   claimDueEmails,
   markEmailFailure,
   markEmailSent,
   reclaimStaleProcessingEmails,
   type EmailMessageRecord,
} from '../modules/email/email-queue.service';

export interface EmailQueueBatchResult {
   claimed: number;
   sent: number;
   retried: number;
   exhausted: number;
}

export interface EmailQueueWorkerDeps {
   claim: (batchSize: number) => Promise<EmailMessageRecord[]>;
   send: (input: {
      to: string;
      subject: string;
      text?: string;
      html?: string;
      attachments?: unknown[];
   }) => Promise<DirectSendResult>;
   markSent: (
      id: string,
      attempts: number,
      providerMessageId?: string,
      now?: Date
   ) => Promise<void>;
   markFailure: (
      message: Pick<EmailMessageRecord, 'id' | 'attempts' | 'maxAttempts'>,
      error: unknown,
      options?: { baseMs?: number; maxMs?: number; now?: Date }
   ) => Promise<{ status: 'PENDING' | 'FAILED' }>;
   batchSize: number;
   retryBaseMs: number;
   retryMaxMs: number;
   now: () => Date;
}

function defaultDeps(
   overrides?: Partial<EmailQueueWorkerDeps>
): EmailQueueWorkerDeps {
   return {
      claim: claimDueEmails,
      send: sendMailDirect,
      markSent: markEmailSent,
      markFailure: markEmailFailure,
      batchSize: envConfig.EMAIL_QUEUE_BATCH_SIZE,
      retryBaseMs: envConfig.EMAIL_QUEUE_RETRY_BASE_MS,
      retryMaxMs: envConfig.EMAIL_QUEUE_RETRY_MAX_MS,
      now: () => new Date(),
      ...overrides,
   };
}

/**
 * Claim and deliver a single bounded batch of ready emails.
 */
export async function processEmailQueueBatch(
   overrides?: Partial<EmailQueueWorkerDeps>
): Promise<EmailQueueBatchResult> {
   const deps = defaultDeps(overrides);
   const messages = await deps.claim(deps.batchSize);

   const result: EmailQueueBatchResult = {
      claimed: messages.length,
      sent: 0,
      retried: 0,
      exhausted: 0,
   };

   for (const message of messages) {
      const attachments = Array.isArray(message.attachments)
         ? message.attachments
         : undefined;

      try {
         const sendResult = await deps.send({
            to: message.to,
            subject: message.subject,
            text: message.text ?? undefined,
            html: message.html ?? undefined,
            attachments,
         });

         if (sendResult.ok) {
            await deps.markSent(
               message.id,
               message.attempts + 1,
               sendResult.messageId,
               deps.now()
            );
            result.sent += 1;
            continue;
         }

         const failure = await deps.markFailure(
            message,
            sendResult.error || 'Email provider rejected message',
            {
               baseMs: deps.retryBaseMs,
               maxMs: deps.retryMaxMs,
               now: deps.now(),
            }
         );
         if (failure.status === 'FAILED') {
            result.exhausted += 1;
         } else {
            result.retried += 1;
         }
      } catch (error) {
         const failure = await deps.markFailure(message, error, {
            baseMs: deps.retryBaseMs,
            maxMs: deps.retryMaxMs,
            now: deps.now(),
         });
         if (failure.status === 'FAILED') {
            result.exhausted += 1;
         } else {
            result.retried += 1;
         }
      }
   }

   return result;
}

let emailWorkerTimer: NodeJS.Timeout | null = null;
let isDraining = false;

export function startEmailQueueWorker(): void {
   if (!envConfig.EMAIL_QUEUE_ENABLED) {
      logger.info('Email queue worker is disabled');
      return;
   }

   stopEmailQueueWorker();

   const tick = async () => {
      if (isDraining) return;
      isDraining = true;
      try {
         const reclaimed = await reclaimStaleProcessingEmails();
         if (reclaimed.requeued > 0 || reclaimed.failed > 0) {
            logger.warn(
               reclaimed,
               'Reclaimed stale PROCESSING email queue rows after worker interruption'
            );
         }
         await processEmailQueueBatch();
      } catch (error) {
         logger.error({ err: error }, 'Email queue worker tick failed');
      } finally {
         isDraining = false;
      }
   };

   void tick();
   emailWorkerTimer = setInterval(() => {
      void tick();
   }, envConfig.EMAIL_QUEUE_POLL_INTERVAL_MS);
   emailWorkerTimer.unref?.();

   logger.info(
      {
         pollIntervalMs: envConfig.EMAIL_QUEUE_POLL_INTERVAL_MS,
         batchSize: envConfig.EMAIL_QUEUE_BATCH_SIZE,
      },
      'Email queue worker started'
   );
}

export function stopEmailQueueWorker(): void {
   if (emailWorkerTimer) {
      clearInterval(emailWorkerTimer);
      emailWorkerTimer = null;
      logger.info('Email queue worker stopped');
   }
}
