// src/jobs/announcement-publisher.worker.ts
//
// Background worker polling due scheduled announcements every 30 seconds.
// Uses PostgreSQL `FOR UPDATE SKIP LOCKED` to prevent duplicate concurrent processing.
// Updates status to published, sets publishedAt, and emits announcement.published.

import EventEmitter from 'events';
import { Prisma } from '@prisma/client';
import type { Announcement } from '@prisma/client';
import { prisma } from '../utils/prisma.utils';
import { logger } from '../utils/logger.utils';
import { emitAuditEvent } from '../utils/audit.utils';
import { announcementEventEmitter } from '../modules/announcements/announcements.service';
import { AnnouncementStatus } from '../modules/announcements/announcements.types';

export { announcementEventEmitter, AnnouncementStatus };

export const DEFAULT_ANNOUNCEMENT_POLL_INTERVAL_MS = 30_000; // 30 seconds
export const DEFAULT_ANNOUNCEMENT_BATCH_SIZE = 50;
export const ANNOUNCEMENT_PUBLISHED_EVENT = 'announcement.published';

type PrismaTx = Omit<
   typeof prisma,
   '$connect' | '$disconnect' | '$on' | '$transaction' | '$use' | '$extends'
>;

export interface AnnouncementPublisherWorkerOptions {
   pollingIntervalMs?: number;
   batchSize?: number;
   prismaClient?: typeof prisma;
   now?: () => Date;
   eventEmitter?: EventEmitter;
   fetchDueAndLock?: (now: Date, limit: number) => Promise<Announcement[]>;
   markPublished?: (ids: string[], publishedAt: Date) => Promise<void>;
   onError?: (error: unknown) => void;
}

export class AnnouncementPublisherWorker {
   private timer: NodeJS.Timeout | null = null;
   private inFlightPoll: Promise<Announcement[]> | null = null;
   private stopping = false;

   public readonly pollingIntervalMs: number;
   public readonly batchSize: number;
   private readonly prismaClient: typeof prisma;
   private readonly now: () => Date;
   public readonly eventEmitter: EventEmitter;
   private readonly customFetchDueAndLock?: (
      now: Date,
      limit: number
   ) => Promise<Announcement[]>;
   private readonly customMarkPublished?: (
      ids: string[],
      publishedAt: Date
   ) => Promise<void>;
   private readonly onError?: (error: unknown) => void;

   constructor(options: AnnouncementPublisherWorkerOptions = {}) {
      this.pollingIntervalMs =
         options.pollingIntervalMs ?? DEFAULT_ANNOUNCEMENT_POLL_INTERVAL_MS;
      this.batchSize = Math.max(
         1,
         options.batchSize ?? DEFAULT_ANNOUNCEMENT_BATCH_SIZE
      );
      this.prismaClient = options.prismaClient ?? prisma;
      this.now = options.now ?? (() => new Date());
      this.eventEmitter = options.eventEmitter ?? announcementEventEmitter;
      this.customFetchDueAndLock = options.fetchDueAndLock;
      this.customMarkPublished = options.markPublished;
      this.onError = options.onError;
   }

   public isRunning(): boolean {
      return this.timer !== null;
   }

   /**
    * Starts the periodic background polling loop.
    */
   public start(): void {
      if (this.timer) {
         logger.warn('AnnouncementPublisherWorker is already running');
         return;
      }

      this.stopping = false;
      logger.info(
         {
            intervalMs: this.pollingIntervalMs,
            batchSize: this.batchSize,
         },
         'AnnouncementPublisherWorker started'
      );

      void this.pollOnce();

      this.timer = setInterval(() => {
         if (!this.stopping) {
            void this.pollOnce();
         }
      }, this.pollingIntervalMs);

      if (typeof this.timer.unref === 'function') {
         this.timer.unref();
      }
   }

   /**
    * Stops the background polling loop and optionally awaits an in-flight cycle.
    */
   public async stop(drain = false): Promise<void> {
      this.stopping = true;
      if (this.timer) {
         clearInterval(this.timer);
         this.timer = null;
         logger.info('AnnouncementPublisherWorker stopped');
      }

      if (drain && this.inFlightPoll) {
         await this.inFlightPoll.catch(() => []);
      }
   }

   /**
    * Polls and publishes due scheduled announcements.
    * Coalesces overlapping triggers and uses `FOR UPDATE SKIP LOCKED` to
    * prevent duplicate claims across concurrent workers.
    */
   public async pollOnce(): Promise<Announcement[]> {
      if (this.inFlightPoll) {
         logger.debug(
            'AnnouncementPublisherWorker poll coalesced: cycle in flight'
         );
         return this.inFlightPoll;
      }

      this.inFlightPoll = this.executePollCycle().finally(() => {
         this.inFlightPoll = null;
      });

      return this.inFlightPoll;
   }

   private async executePollCycle(): Promise<Announcement[]> {
      const startedAt = Date.now();
      const currentDate = this.now();

      try {
         const published = this.customFetchDueAndLock
            ? await this.publishWithCustomHooks(currentDate)
            : await this.publishWithTransaction(currentDate);

         if (published.length > 0) {
            await this.notifyPublished(published);
            logger.info(
               {
                  count: published.length,
                  durationMs: Date.now() - startedAt,
               },
               'Published scheduled announcements'
            );
         }

         return published;
      } catch (error) {
         logger.error(
            { error, durationMs: Date.now() - startedAt },
            'AnnouncementPublisherWorker poll failed'
         );
         this.onError?.(error);
         return [];
      }
   }

   private async publishWithCustomHooks(
      currentDate: Date
   ): Promise<Announcement[]> {
      const dueRows = await this.customFetchDueAndLock!(
         currentDate,
         this.batchSize
      );
      if (!dueRows || dueRows.length === 0) {
         return [];
      }

      const ids = dueRows.map(row => row.id);
      if (this.customMarkPublished) {
         await this.customMarkPublished(ids, currentDate);
      }

      return dueRows.map(row => ({
         ...row,
         status: AnnouncementStatus.published,
         publishedAt: currentDate,
         updatedAt: currentDate,
      }));
   }

   private async publishWithTransaction(
      currentDate: Date
   ): Promise<Announcement[]> {
      return this.prismaClient.$transaction(async tx => {
         const txClient = tx as unknown as PrismaTx;

         if (typeof txClient.$queryRaw === 'function') {
            try {
               const claimed = await txClient.$queryRaw<Announcement[]>(
                  Prisma.sql`
                     WITH due AS (
                        SELECT "id"
                        FROM "announcements"
                        WHERE "status"::text = ${AnnouncementStatus.scheduled}
                          AND "scheduledAt" <= ${currentDate}
                        ORDER BY "scheduledAt" ASC
                        LIMIT ${this.batchSize}
                        FOR UPDATE SKIP LOCKED
                     )
                     UPDATE "announcements" AS a
                     SET "status" = ${AnnouncementStatus.published}::"AnnouncementStatus",
                         "publishedAt" = ${currentDate},
                         "updatedAt" = ${currentDate}
                     FROM due
                     WHERE a."id" = due."id"
                     RETURNING a.*
                  `
               );

               if (Array.isArray(claimed)) {
                  return claimed;
               }
            } catch (err) {
               logger.debug(
                  { err },
                  'Raw CTE SKIP LOCKED query unavailable, falling back to model query'
               );
            }
         }

         // Fallback for test/mock Prisma clients without raw SQL support
         const dueRows = await txClient.announcement.findMany({
            where: {
               status: AnnouncementStatus.scheduled,
               scheduledAt: { lte: currentDate },
            },
            orderBy: { scheduledAt: 'asc' },
            take: this.batchSize,
         });

         if (!dueRows || dueRows.length === 0) {
            return [];
         }

         const ids = dueRows.map(row => row.id);
         await txClient.announcement.updateMany({
            where: {
               id: { in: ids },
               status: AnnouncementStatus.scheduled,
            },
            data: {
               status: AnnouncementStatus.published,
               publishedAt: currentDate,
               updatedAt: currentDate,
            },
         });

         return dueRows.map(row => ({
            ...row,
            status: AnnouncementStatus.published,
            publishedAt: currentDate,
            updatedAt: currentDate,
         }));
      });
   }

   private async notifyPublished(published: Announcement[]): Promise<void> {
      const sideEffects = published.map(async item => {
         this.eventEmitter.emit(ANNOUNCEMENT_PUBLISHED_EVENT, item);

         const keyId = (item as Announcement & { keyId?: string | null }).keyId;
         try {
            await emitAuditEvent({
               actor: 'AnnouncementPublisherWorker',
               action: ANNOUNCEMENT_PUBLISHED_EVENT,
               target: 'announcement',
               targetId: item.id,
               metadata: { keyId: keyId ?? null },
            });
         } catch (auditErr) {
            logger.warn(
               { auditErr, announcementId: item.id },
               'Failed to emit audit event for published announcement'
            );
         }
      });

      await Promise.allSettled(sideEffects);
   }
}

let defaultPublisherWorker: AnnouncementPublisherWorker | null = null;

export function startAnnouncementPublisherWorker(
   options?: AnnouncementPublisherWorkerOptions
): AnnouncementPublisherWorker {
   if (!defaultPublisherWorker) {
      defaultPublisherWorker = new AnnouncementPublisherWorker(options);
   }
   defaultPublisherWorker.start();
   return defaultPublisherWorker;
}

export async function stopAnnouncementPublisherWorker(
   drain = false
): Promise<void> {
   if (defaultPublisherWorker) {
      const worker = defaultPublisherWorker;
      defaultPublisherWorker = null;
      await worker.stop(drain);
   }
}

export function getAnnouncementPublisherWorker(): AnnouncementPublisherWorker | null {
   return defaultPublisherWorker;
}
