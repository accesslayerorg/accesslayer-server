import {
   expireBundles,
   reconcileBundles,
} from '../modules/bundles/bundle.service';
import { logger } from '../utils/logger.utils';

let timer: NodeJS.Timeout | undefined;
let busy = false;
async function tick() {
   if (busy) return;
   busy = true;
   try {
      await expireBundles();
      await reconcileBundles();
   } catch (err) {
      logger.error({ err }, 'Bundle maintenance failed');
   } finally {
      busy = false;
   }
}

export function startBundleExpiryJob() {
   if (timer) return;
   void tick();
   timer = setInterval(() => void tick(), 60_000);
   timer.unref();
}

export function stopBundleExpiryJob() {
   if (timer) clearInterval(timer);
   timer = undefined;
}
