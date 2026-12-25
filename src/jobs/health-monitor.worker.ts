// src/jobs/health-monitor.worker.ts
// Scans every open lending-vault position on a fixed interval, recomputes its
// health from the collateral key's TWAP, and stores the result in vault_health.
// A borrower is flagged (warningAt) the first pass their health drops below the
// warning threshold; the flag is cleared on recovery so each drop warns once.

import { envConfig } from '../config';
import { logger } from '../utils/logger.utils';
import { runScheduledJob } from '../utils/als.utils';
import { prisma } from '../utils/prisma.utils';
import {
   computeVaultHealth,
   HEALTH_WARNING_THRESHOLD,
   loadCollateralPriceXlm,
} from '../modules/vault/vault-health.service';

/** The monitor sweeps all open positions every 30 seconds. */
export const HEALTH_MONITOR_INTERVAL_MS = 30_000;
export const HEALTH_MONITOR_CONCURRENCY = 10;

export interface HealthMonitorResult {
   scanned: number;
   warned: number;
   skipped: number;
}

type CollateralPriceLoader = (
   keyId: string,
   now: Date
) => Promise<number | null>;

type OpenPositionRow = Awaited<
   ReturnType<
      typeof prisma.lendingPosition.findMany<{
         where: { liquidatedAt: null };
         include: { health: { select: { warningAt: true } } };
      }>
   >
>[number];

let monitorTimer: ReturnType<typeof setInterval> | null = null;
let monitorInFlight: Promise<HealthMonitorResult> | null = null;
let monitorStopping = false;

async function evaluatePosition(
   position: OpenPositionRow,
   now: Date,
   priceCache: Map<string, Promise<number | null>>
): Promise<'warned' | 'ok' | 'skipped'> {
   let pricePromise = priceCache.get(position.collateralKeyId);
   if (!pricePromise) {
      pricePromise =
         priceCache.get(position.collateralKeyId) ?? Promise.resolve(null);
   }

   const price = await pricePromise;
   if (price === null || !Number.isFinite(price) || price <= 0) {
      return 'skipped';
   }

   const health = computeVaultHealth(
      {
         collateralQuantity: Number(position.collateralQuantity),
         principalXlm: Number(position.principalXlm),
         interestRateBps: position.interestRateBps,
         openedAt: position.openedAt,
      },
      price,
      now
   );

   const previousWarningAt = position.health?.warningAt ?? null;
   const isWarning = health.healthFactor < HEALTH_WARNING_THRESHOLD;
   const newlyWarned = isWarning && previousWarningAt === null;

   const data = {
      wallet: position.wallet,
      healthFactor: health.healthFactor,
      collateralValueXlm: health.collateralValueXlm,
      debtXlm: health.debtXlm,
      liquidationPriceXlm: health.liquidationPriceXlm,
      warningAt: isWarning ? (previousWarningAt ?? now) : null,
      computedAt: now,
   };

   await prisma.vaultHealth.upsert({
      where: { positionId: position.id },
      create: { positionId: position.id, ...data },
      update: data,
   });

   return newlyWarned ? 'warned' : 'ok';
}

/**
 * One monitor sweep. Positions whose collateral price cannot be read keep
 * their previous health row and are reported as skipped. Coalesces overlapping
 * sweeps so concurrent ticks do not race upserts.
 */
export async function runHealthMonitorPass(
   now: Date = new Date(),
   loadPrice: CollateralPriceLoader = loadCollateralPriceXlm
): Promise<HealthMonitorResult> {
   if (monitorInFlight) {
      logger.debug('health-monitor: sweep coalesced (cycle in flight)');
      return monitorInFlight;
   }

   monitorInFlight = executeHealthMonitorPass(now, loadPrice).finally(() => {
      monitorInFlight = null;
   });

   return monitorInFlight;
}

async function executeHealthMonitorPass(
   now: Date,
   loadPrice: CollateralPriceLoader
): Promise<HealthMonitorResult> {
   const startedAt = Date.now();
   const batchSize = 200;
   const positions: Awaited<ReturnType<typeof prisma.lendingPosition.findMany>> = [];
   let cursor: string | undefined;

   for (;;) {
      const page = await prisma.lendingPosition.findMany({
         where: { liquidatedAt: null },
         include: { health: { select: { warningAt: true } } },
         orderBy: { id: 'asc' },
         take: batchSize,
         ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
      });
      if (page.length === 0) break;
      positions.push(...page);
      if (page.length < batchSize) break;
      cursor = page[page.length - 1].id;
   }

   const priceCache = new Map<string, Promise<number | null>>();
   for (const position of positions) {
      if (!priceCache.has(position.collateralKeyId)) {
         const loaderPromise = loadPrice(position.collateralKeyId, now).catch(
            err => {
               logger.warn(
                  { err, collateralKeyId: position.collateralKeyId },
                  'health-monitor: failed to load collateral TWAP price'
               );
               return null;
            }
         );
         priceCache.set(position.collateralKeyId, loaderPromise);
      }
   }

   let warned = 0;
   let skipped = 0;

   for (let i = 0; i < positions.length; i += HEALTH_MONITOR_CONCURRENCY) {
      const chunk = positions.slice(i, i + HEALTH_MONITOR_CONCURRENCY);
      const outcomes = await Promise.allSettled(
         chunk.map(position => evaluatePosition(position, now, priceCache))
      );

      for (let j = 0; j < outcomes.length; j += 1) {
         const outcome = outcomes[j];
         if (outcome.status === 'rejected') {
            skipped += 1;
            logger.error(
               { err: outcome.reason, positionId: chunk[j].id },
               'health-monitor: failed to evaluate position'
            );
            continue;
         }
         if (outcome.value === 'warned') {
            warned += 1;
         } else if (outcome.value === 'skipped') {
            skipped += 1;
         }
      }
   }

   const result = { scanned: positions.length, warned, skipped };
   logger.debug(
      { ...result, durationMs: Date.now() - startedAt },
      'health-monitor: sweep completed'
   );

   return result;
}

export function startHealthMonitorWorker(): void {
   if (!envConfig.VAULT_HEALTH_MONITOR_ENABLED) {
      logger.info('health-monitor worker is disabled');
      return;
   }

   if (monitorTimer) {
      logger.warn('health-monitor worker is already running');
      return;
   }

   monitorStopping = false;

   const run = async () => {
      if (monitorStopping) {
         return;
      }
      try {
         await runScheduledJob('health-monitor', () => runHealthMonitorPass());
      } catch (error) {
         logger.error(
            { err: error },
            'health-monitor failed with an unexpected error'
         );
      }
   };

   void run();
   monitorTimer = setInterval(() => {
      void run();
   }, HEALTH_MONITOR_INTERVAL_MS);

   if (
      typeof monitorTimer === 'object' &&
      monitorTimer !== null &&
      'unref' in monitorTimer
   ) {
      (monitorTimer as { unref?: () => void }).unref?.();
   }

   logger.info(
      { intervalMs: HEALTH_MONITOR_INTERVAL_MS },
      'health-monitor worker started'
   );
}

export async function stopHealthMonitorWorker(drain = false): Promise<void> {
   monitorStopping = true;
   if (monitorTimer) {
      clearInterval(monitorTimer);
      monitorTimer = null;
      logger.info('health-monitor worker stopped');
   }

   if (drain && monitorInFlight) {
      await monitorInFlight.catch(() => undefined);
   }
}
