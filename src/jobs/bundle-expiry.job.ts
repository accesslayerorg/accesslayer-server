import { logger } from '../utils/logger.utils';
import { expireDueBundles } from '../modules/bundles/bundles.service';

/**
 * Background sweep for issue #1536: moves `active` bundles past their expiry
 * to `expired`. The read and purchase paths both check the timestamp
 * directly, so this job keeps stored status honest rather than being the
 * thing that enforces expiry.
 */
const SWEEP_INTERVAL_MS = 60_000;
let sweepTimer: ReturnType<typeof setInterval> | null = null;

export async function expireBundlesOnce(): Promise<number> {
   const count = await expireDueBundles();
   if (count > 0) {
      logger.info({ count }, 'expired due bundles');
   }
   return count;
}

export function startBundleExpiryJob(): void {
   if (sweepTimer) {
      return;
   }

   const run = async () => {
      try {
         await expireBundlesOnce();
      } catch (error) {
         logger.error({ err: error }, 'bundleExpiry job failed');
      }
   };

   sweepTimer = setInterval(() => {
      void run();
   }, SWEEP_INTERVAL_MS);
   sweepTimer.unref?.();
}

export function stopBundleExpiryJob(): void {
   if (sweepTimer) {
      clearInterval(sweepTimer);
      sweepTimer = null;
   }
}
