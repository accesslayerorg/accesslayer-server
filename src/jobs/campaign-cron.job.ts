// src/jobs/campaign-cron.job.ts
// Background cron services for campaigns:
// 1. Daily cron evaluating active campaign criteria against wallet activity
//    and calling qualify_wallet on-chain for newly eligible wallets.
// 2. Campaign end cron transitioning ended campaigns to claimable state.

import { envConfig } from '../config';
import { logger } from '../utils/logger.utils';
import {
   evaluateActiveCampaigns,
   transitionEndedCampaigns,
   type CampaignServiceDeps,
} from '../modules/campaigns';

const MIN_INTERVAL_MS = 1_000;

let evaluationTimer: NodeJS.Timeout | null = null;
let endCheckTimer: NodeJS.Timeout | null = null;

let evaluationInFlight: Promise<
   Awaited<ReturnType<typeof executeDailyEvaluation>>
> | null = null;
let endCheckInFlight: Promise<
   Awaited<ReturnType<typeof executeCampaignEndCheck>>
> | null = null;

let evaluationStopping = false;
let endCheckStopping = false;

function resolveIntervalMs(rawMs: number, jobName: string): number {
   if (!Number.isFinite(rawMs) || rawMs <= 0) {
      logger.warn(
         { rawMs, jobName },
         'Invalid cron interval; falling back to minimum'
      );
      return MIN_INTERVAL_MS;
   }
   return Math.max(MIN_INTERVAL_MS, rawMs);
}

async function executeDailyEvaluation(deps?: Partial<CampaignServiceDeps>) {
   const startedAt = Date.now();
   const transitionResult = await transitionEndedCampaigns(deps);
   const evaluationResult = await evaluateActiveCampaigns(deps);

   logger.info(
      {
         transitionedCampaigns: transitionResult.transitionedCount,
         scannedCampaigns: evaluationResult.scannedCampaigns,
         qualifiedCount: evaluationResult.qualifiedCount,
         failedCount: evaluationResult.failedCount,
         alreadyQualifiedSkipped: evaluationResult.alreadyQualifiedSkipped,
         durationMs: Date.now() - startedAt,
      },
      'Daily campaign evaluation job cycle completed'
   );

   return {
      transitionResult,
      evaluationResult,
   };
}

async function executeCampaignEndCheck(deps?: Partial<CampaignServiceDeps>) {
   const startedAt = Date.now();
   const transitionResult = await transitionEndedCampaigns(deps);

   logger.info(
      {
         transitionedCampaigns: transitionResult.transitionedCount,
         campaignIds: transitionResult.campaignIds,
         durationMs: Date.now() - startedAt,
      },
      'Campaign end check cycle completed'
   );

   return transitionResult;
}

/**
 * Runs the daily campaign evaluation cycle.
 * Coalesces overlapping runs so concurrent ticks do not double-submit on-chain calls.
 */
export async function runDailyCampaignEvaluation(
   deps?: Partial<CampaignServiceDeps>
) {
   if (evaluationInFlight) {
      logger.debug('Daily campaign evaluation coalesced: cycle in flight');
      return evaluationInFlight;
   }

   evaluationInFlight = executeDailyEvaluation(deps).finally(() => {
      evaluationInFlight = null;
   });

   return evaluationInFlight;
}

/**
 * Runs the campaign expiry transition check.
 * Coalesces overlapping runs so concurrent ticks do not race transitions.
 */
export async function runCampaignEndCheck(deps?: Partial<CampaignServiceDeps>) {
   if (endCheckInFlight) {
      logger.debug('Campaign end check coalesced: cycle in flight');
      return endCheckInFlight;
   }

   endCheckInFlight = executeCampaignEndCheck(deps).finally(() => {
      endCheckInFlight = null;
   });

   return endCheckInFlight;
}

export function startCampaignDailyEvaluationJob(): void {
   if (!envConfig.CAMPAIGN_CRON_ENABLED) {
      logger.info('Campaign daily evaluation job is disabled');
      return;
   }

   if (evaluationTimer) {
      logger.warn('Campaign daily evaluation job is already running');
      return;
   }

   evaluationStopping = false;
   const intervalMs = resolveIntervalMs(
      envConfig.CAMPAIGN_EVALUATION_INTERVAL_HOURS * 60 * 60 * 1000,
      'campaign-daily-evaluation'
   );

   const run = async () => {
      if (evaluationStopping) {
         return;
      }
      try {
         await runDailyCampaignEvaluation();
      } catch (error) {
         logger.error(
            { err: error },
            'Campaign daily evaluation job failed with an unexpected error'
         );
      }
   };

   void run();
   evaluationTimer = setInterval(() => {
      void run();
   }, intervalMs);

   if (typeof evaluationTimer.unref === 'function') {
      evaluationTimer.unref();
   }

   logger.info(
      { intervalHours: envConfig.CAMPAIGN_EVALUATION_INTERVAL_HOURS },
      'Campaign daily evaluation job started'
   );
}

export async function stopCampaignDailyEvaluationJob(
   drain = false
): Promise<void> {
   evaluationStopping = true;
   if (evaluationTimer) {
      clearInterval(evaluationTimer);
      evaluationTimer = null;
      logger.info('Campaign daily evaluation job stopped');
   }

   if (drain && evaluationInFlight) {
      await evaluationInFlight.catch(() => undefined);
   }
}

export function startCampaignEndJob(): void {
   if (!envConfig.CAMPAIGN_CRON_ENABLED) {
      logger.info('Campaign end check job is disabled');
      return;
   }

   if (endCheckTimer) {
      logger.warn('Campaign end check job is already running');
      return;
   }

   endCheckStopping = false;
   const intervalMs = resolveIntervalMs(
      envConfig.CAMPAIGN_END_CHECK_INTERVAL_MINUTES * 60 * 1000,
      'campaign-end-check'
   );

   const run = async () => {
      if (endCheckStopping) {
         return;
      }
      try {
         await runCampaignEndCheck();
      } catch (error) {
         logger.error(
            { err: error },
            'Campaign end check job failed with an unexpected error'
         );
      }
   };

   void run();
   endCheckTimer = setInterval(() => {
      void run();
   }, intervalMs);

   if (typeof endCheckTimer.unref === 'function') {
      endCheckTimer.unref();
   }

   logger.info(
      { intervalMinutes: envConfig.CAMPAIGN_END_CHECK_INTERVAL_MINUTES },
      'Campaign end check job started'
   );
}

export async function stopCampaignEndJob(drain = false): Promise<void> {
   endCheckStopping = true;
   if (endCheckTimer) {
      clearInterval(endCheckTimer);
      endCheckTimer = null;
      logger.info('Campaign end check job stopped');
   }

   if (drain && endCheckInFlight) {
      await endCheckInFlight.catch(() => undefined);
   }
}

export function startCampaignCronJobs(): void {
   startCampaignDailyEvaluationJob();
   startCampaignEndJob();
}

export async function stopCampaignCronJobs(drain = false): Promise<void> {
   await Promise.allSettled([
      stopCampaignDailyEvaluationJob(drain),
      stopCampaignEndJob(drain),
   ]);
}
