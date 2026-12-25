import { z } from 'zod';
import { booleanCoerce } from './helpers';

/**
 * Background job configuration: cleanup workers, cron schedules, and data
 * retention settings.
 */
export const jobsSchema = z.object({
   // Ownership snapshot cleanup job
   OWNERSHIP_SNAPSHOT_TABLE_NAME: z
      .string()
      .min(1)
      .default('creator_ownership_snapshots'),
   OWNERSHIP_SNAPSHOT_CLEANUP_DRY_RUN: z.coerce.boolean().default(true),
   OWNERSHIP_SNAPSHOT_RETENTION_DAYS: z.coerce
      .number()
      .int()
      .positive()
      .default(30),
   OWNERSHIP_SNAPSHOT_CLEANUP_ENABLED: z.coerce.boolean().default(false),
   OWNERSHIP_SNAPSHOT_CLEANUP_INTERVAL_MINUTES: z.coerce
      .number()
      .int()
      .positive()
      .default(60),

   // Price history cleanup job (#893) — prunes creator_price_history rows
   // older than the retention window so TWAP/range queries stay fast.
   PRICE_HISTORY_RETENTION_DAYS: z.coerce.number().int().positive().default(30),
   PRICE_HISTORY_CLEANUP_ENABLED: z.coerce.boolean().default(true),
   PRICE_HISTORY_CLEANUP_INTERVAL_MINUTES: z.coerce
      .number()
      .int()
      .positive()
      .default(60),

   // Session activity logging and anomaly detection (#1035)
   SESSION_ACTIVITY_LOGGING_ENABLED: booleanCoerce.default(true),
   SESSION_ACTIVITY_RETENTION_DAYS: z.coerce
      .number()
      .int()
      .positive()
      .default(30),
   SESSION_ACTIVITY_CLEANUP_ENABLED: booleanCoerce.default(true),
   SESSION_ACTIVITY_CLEANUP_INTERVAL_MINUTES: z.coerce
      .number()
      .int()
      .positive()
      .default(60),

   SESSION_ANOMALY_RATE_WINDOW_MINUTES: z.coerce
      .number()
      .int()
      .positive()
      .default(5),
   SESSION_ANOMALY_RATE_THRESHOLD: z.coerce
      .number()
      .int()
      .positive()
      .default(120),
   SESSION_ANOMALY_UNUSUAL_HOUR_START: z.coerce
      .number()
      .int()
      .min(0)
      .max(23)
      .default(1),
   SESSION_ANOMALY_UNUSUAL_HOUR_END: z.coerce
      .number()
      .int()
      .min(0)
      .max(23)
      .default(5),

   // Daily bounded retention worker. Keep dry-run enabled until an operator
   // explicitly opts into deleting production data.
   RETENTION_WORKER_ENABLED: booleanCoerce.default(true),
   RETENTION_DRY_RUN: booleanCoerce.default(true),

   // Partition maintenance (#1333)
   PARTITION_MANAGER_ENABLED: booleanCoerce.default(true),
   PARTITION_RETENTION_MONTHS: z.coerce.number().int().positive().default(12),
   PARTITION_PRECREATE_MONTHS: z.coerce.number().int().positive().default(3),

   // Price movement detection job (feeds price_moved notifications)
   DETECT_PRICE_MOVEMENTS_ENABLED: booleanCoerce.default(true),
   DETECT_PRICE_MOVEMENTS_INTERVAL_MINUTES: z.coerce
      .number()
      .int()
      .positive()
      .default(5),

   // TWAP computation job (#963) — recomputes 1h/4h/24h TWAP per active key.
   TWAP_COMPUTATION_ENABLED: booleanCoerce.default(true),
   TWAP_COMPUTATION_INTERVAL_MINUTES: z.coerce
      .number()
      .int()
      .positive()
      .default(5),

   // Minimum observations a TWAPUpdated snapshot must carry for the
   // GET /keys/:key_id/twap endpoint to treat it as valid (#1082). Below this
   // the endpoint responds with TWAPInvalid instead of a price.
   TWAP_MIN_OBSERVATIONS: z.coerce.number().int().positive().default(3),

   // Governance proposal sync job
   GOVERNANCE_SYNC_ENABLED: booleanCoerce.default(false),
   GOVERNANCE_SYNC_INTERVAL_MINUTES: z.coerce
      .number()
      .int()
      .positive()
      .default(5),

   // Campaign evaluation and expiry cron (#campaign-cron)
   CAMPAIGN_CRON_ENABLED: booleanCoerce.default(true),
   CAMPAIGN_EVALUATION_INTERVAL_HOURS: z.coerce.number().int().positive().default(24),
   CAMPAIGN_END_CHECK_INTERVAL_MINUTES: z.coerce.number().int().positive().default(60),
   CAMPAIGN_QUALIFICATION_BATCH_SIZE: z.coerce.number().int().positive().default(100),
   CAMPAIGN_QUALIFICATION_CONCURRENCY: z.coerce.number().int().positive().default(5),

   // Persistent email queue (#1447)
   EMAIL_QUEUE_ENABLED: booleanCoerce.default(true),
   EMAIL_QUEUE_POLL_INTERVAL_MS: z.coerce.number().int().positive().default(5000),
   EMAIL_QUEUE_BATCH_SIZE: z.coerce.number().int().min(1).max(100).default(20),
   EMAIL_QUEUE_MAX_ATTEMPTS: z.coerce.number().int().min(1).max(20).default(5),
   EMAIL_QUEUE_RETRY_BASE_MS: z.coerce.number().int().positive().default(5000),
   EMAIL_QUEUE_RETRY_MAX_MS: z.coerce.number().int().positive().default(300_000),
});
