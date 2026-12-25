import {
   startBundleExpiryJob,
   stopBundleExpiryJob,
} from './jobs/bundle-expiry.job';
/// <reference types="node" />
import app from './app';

import { envConfig } from './config';
import { logger } from './utils/logger.utils';
import { prisma } from './utils/prisma.utils';
import { verifyMigrationChecksums } from './utils/migration-checksum.utils';
import {
   IndexerFlagsConfigError,
   runIndexerFeatureFlagsStartupCheck,
} from './utils/indexer-flags-startup-check.utils';
import { checkOptionalDependencies } from './utils/startup.utils';
import { describeDatabasePoolConfig } from './utils/db-pool-config.utils';
import { stopOwnershipSnapshotCleanupJob } from './jobs/ownership-snapshot-cleanup.job';
import {
   startDetectPriceMovementsJob,
   stopDetectPriceMovementsJob,
} from './jobs/detect-price-movements.job';
import {
   startGovernanceSyncJob,
   stopGovernanceSyncJob,
} from './jobs/governance-sync.job';
import {
   startPriceHistoryCleanupJob,
   stopPriceHistoryCleanupJob,
} from './jobs/price-history-cleanup.job';
import {
   startTwapComputationJob,
   stopTwapComputationJob,
} from './jobs/twap-computation.job';
import {
   startHealthMonitorWorker,
   stopHealthMonitorWorker,
} from './jobs/health-monitor.worker';
import {
   startLiquidationKeeper,
   stopLiquidationKeeper,
} from './jobs/liquidation-keeper.job';
import {
   startFlashLoanViolationCleanupJob,
   stopFlashLoanViolationCleanupJob,
} from './jobs/flash-loan-violation-cleanup.job';
import {
   startStatusProbeJob,
   stopStatusProbeJob,
} from './jobs/status-probe.job';
import {
   startCacheWarmerWorker,
   stopCacheWarmerWorker,
} from './workers/cache-warmer.worker';
import {
   startSessionActivityCleanupJob,
   stopSessionActivityCleanupJob,
} from './jobs/session-activity-cleanup.job';
import {
   startRetentionWorker,
   stopRetentionWorker,
} from './workers/retention.worker';
import {
   startAccountLifecycleWorker,
   stopAccountLifecycleWorker,
} from './workers/account-lifecycle.worker';
import {
   startPartitionManagerWorker,
   stopPartitionManagerWorker,
} from './workers/partition-manager.worker';
import {
   startCampaignCronJobs,
   stopCampaignCronJobs,
} from './jobs/campaign-cron.job';
import {
   startAnnouncementPublisherWorker,
   stopAnnouncementPublisherWorker,
} from './jobs/announcement-publisher.worker';
import {
   startLpRewardAccrualJob,
   stopLpRewardAccrualJob,
} from './jobs/lp-reward-accrual.job';
import {
   startRefreshKeyMetricsJob,
   stopRefreshKeyMetricsJob,
} from './jobs/refresh-key-metrics.job';
import {
   startKeyAnalyticsLeaderboardJob,
   stopKeyAnalyticsLeaderboardJob,
} from './jobs/key-analytics-leaderboard.job';
import {
   startPushEventListeners,
   stopPushEventListeners,
} from './modules/push/push.service';
import {
   startAutoInvestListener,
   stopAutoInvestListener,
} from './modules/auto-invest/auto-invest.service';
import { connectRedis, disconnectRedis } from './utils/redis.utils';
import { stopSorobanRpcPool } from './clients/soroban.client';
import {
   broadcastServerClosing,
   closeAllConnections,
} from './utils/sse-fanout.utils';
import { buildStartupConfigSummary } from './utils/config-summary.utils';
import { initKeyCreationMetadataSync } from './modules/keys/key-metadata-sync.service';
import { configureHttpServerTimeouts } from './utils/http-server-timeouts.utils';
import {
   startOrderMatcherWorker,
   stopOrderMatcherWorker,
} from './workers/order-matcher.worker';
import {
   startEmailQueueWorker,
   stopEmailQueueWorker,
} from './workers/email-queue.worker';
import {
   attachPriceWebSocketGateway,
   closePriceWebSocketGateway,
} from './modules/price-stream/price-stream.gateway';

const FATAL_CLEANUP_TIMEOUT_MS = 2000;
const FATAL_LOG_FLUSH_TIMEOUT_MS = 1000;

async function withTimeout<T>(
   operation: Promise<T>,
   timeoutMs: number
): Promise<void> {
   await Promise.race([
      operation,
      new Promise<void>(resolve => setTimeout(resolve, timeoutMs)),
   ]);
}

async function handleFatalProcessError(
   kind: string,
   error: unknown
): Promise<void> {
   // The logger's scrub hook redacts Error messages, stacks, connection strings,
   // bearer tokens, and sensitive fields before they reach the output stream.
   logger.fatal({ error }, kind);

   await withTimeout(
      Promise.allSettled([
         prisma.$disconnect(),
         disconnectRedis(),
         Promise.resolve().then(() => stopSorobanRpcPool()),
      ]).then(() => undefined),
      FATAL_CLEANUP_TIMEOUT_MS
   );

   await withTimeout(
      new Promise<void>(resolve => logger.flush(() => resolve())),
      FATAL_LOG_FLUSH_TIMEOUT_MS
   );

   process.exit(1);
}

async function startServer() {
   try {
      // Validate indexer feature flags before any code paths read them. We
      // fail fast here so operators see every misconfiguration at once
      // instead of cryptic runtime errors later in the boot sequence.
      try {
         runIndexerFeatureFlagsStartupCheck();
      } catch (err) {
         if (err instanceof IndexerFlagsConfigError) {
            logger.error(
               { issues: err.issues },
               'Refusing to start: indexer feature flags are misconfigured'
            );
            process.exit(1);
         }
         throw err;
      }

      await prisma.$connect();
      logger.info('Connected to database');

      await connectRedis();
      logger.info('Connected to Redis');

      // Surface connection-pool settings (no credentials) so connection
      // exhaustion is diagnosable. Logged before the server accepts requests.
      logger.info(
         describeDatabasePoolConfig(),
         'Database connection pool configured'
      );

      // Emit a structured summary of the loaded runtime config: environment
      // context and key feature flags. Values flow through the masking helper,
      // so no secrets or credentials are logged. See
      // utils/config-summary.utils.ts for the curated field selection.
      logger.info(
         buildStartupConfigSummary(),
         'Loaded runtime configuration summary'
      );

      // Verify migrations on startup
      await verifyMigrationChecksums();

      // Check and warn about disabled optional dependencies (non-blocking)
      checkOptionalDependencies();

      startDetectPriceMovementsJob();
      startGovernanceSyncJob();
      startPriceHistoryCleanupJob();
      startTwapComputationJob();
      startHealthMonitorWorker();
      startLiquidationKeeper();
      startFlashLoanViolationCleanupJob();
      startOrderMatcherWorker();
      startStatusProbeJob();
      startCacheWarmerWorker();
      startSessionActivityCleanupJob();
      startRetentionWorker();
      startEmailQueueWorker();
      startAccountLifecycleWorker();
      startPartitionManagerWorker();
      startCampaignCronJobs();
      startBundleExpiryJob();
      startAnnouncementPublisherWorker();
      startLpRewardAccrualJob();
      startRefreshKeyMetricsJob();
      startKeyAnalyticsLeaderboardJob();
      startPushEventListeners();
      initKeyCreationMetadataSync();
      startAutoInvestListener();

      const server = app.listen(envConfig.PORT, () => {
         logger.info(`Server running on port ${envConfig.PORT}`);
      });
      configureHttpServerTimeouts(server, envConfig);
      attachPriceWebSocketGateway(server);

      return server;
   } catch (error) {
      logger.error({ error }, 'Failed to start server');
      await prisma.$disconnect();
      await disconnectRedis().catch(() => {});
      process.exit(1);
   }
}

// Handle uncaught exceptions
process.on('uncaughtException', error => {
   void handleFatalProcessError('Uncaught exception', error);
});

process.on('unhandledRejection', reason => {
   void handleFatalProcessError('Unhandled promise rejection', reason);
});

function createGracefulShutdownHandler(server: ReturnType<typeof app.listen>) {
   let isShuttingDown = false;
   return async () => {
      if (isShuttingDown) {
         logger.warn('Shutdown already in progress, ignoring duplicate signal');
         return;
      }
      isShuttingDown = true;

      const DRAIN_WINDOW_MS = 5000;
      const SHUTDOWN_TIMEOUT_MS = 30000;
      const shutdownTimer = setTimeout(() => {
         logger.error('Shutdown timeout reached, forcing exit');
         process.exit(1);
      }, SHUTDOWN_TIMEOUT_MS);

      logger.info('Shutting down SSE connections');
      broadcastServerClosing();
      await new Promise(resolve => setTimeout(resolve, 1000));
      closeAllConnections();
      closePriceWebSocketGateway(server);

      stopOwnershipSnapshotCleanupJob();
      stopDetectPriceMovementsJob();
      stopGovernanceSyncJob();
      stopPriceHistoryCleanupJob();
      stopTwapComputationJob();
      stopHealthMonitorWorker();
      stopLiquidationKeeper();
      stopFlashLoanViolationCleanupJob();
      stopOrderMatcherWorker();
      stopStatusProbeJob();
      stopCacheWarmerWorker();
      stopSessionActivityCleanupJob();
      stopRetentionWorker();
      stopEmailQueueWorker();
      stopAccountLifecycleWorker();
      stopPartitionManagerWorker();
      stopCampaignCronJobs();
      stopBundleExpiryJob();
      stopAnnouncementPublisherWorker();
      stopLpRewardAccrualJob();
      stopRefreshKeyMetricsJob();
      stopKeyAnalyticsLeaderboardJob();
      stopPushEventListeners();
      stopAutoInvestListener();
      stopSorobanRpcPool();

      server.close(async () => {
         clearTimeout(shutdownTimer);
         logger.info('HTTP server closed, draining requests');

         await new Promise(resolve => setTimeout(resolve, DRAIN_WINDOW_MS));

         await prisma.$disconnect();
         logger.info('Database connection closed');

         await disconnectRedis().catch(() => {});
         logger.info('Redis connection closed');

         logger.info('Shutdown complete');
         process.exit(0);
      });
   };
}

startServer().then(server => {
   const shutdownHandler = createGracefulShutdownHandler(server);
   process.on('SIGINT', shutdownHandler);
   process.on('SIGTERM', shutdownHandler);
});
