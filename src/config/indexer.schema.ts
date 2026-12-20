import { z } from 'zod';
import { booleanCoerce } from './helpers';

/**
 * Indexer pipeline tuning, feature flags, leaderboard cache, and slow-query
 * thresholds shared between the indexer and the creator-list query path.
 */
export const indexerSchema = z.object({
   INDEXER_JITTER_FACTOR: z.coerce.number().min(0).max(1).default(0.1),
   BACKGROUND_JOB_LOCK_TTL_MS: z.coerce
      .number()
      .int()
      .positive()
      .default(300000),
   SLOW_QUERY_THRESHOLD_MS: z.coerce.number().int().positive().default(500),
   CREATOR_LIST_SLOW_QUERY_THRESHOLD_MS: z.coerce
      .number()
      .int()
      .positive()
      .default(500),
   INDEXER_CURSOR_STALE_AGE_WARNING_MS: z.coerce
      .number()
      .int()
      .positive()
      .default(300000),
   INDEXER_HEARTBEAT_STALE_THRESHOLD_MS: z.coerce
      .number()
      .positive()
      .default(300000),
   // Ledger gap detection (#1466): warn and report a gap when the last
   // indexed ledger is more than this many ledgers behind the network head.
   INDEXER_LEDGER_GAP_THRESHOLD_LEDGERS: z.coerce
      .number()
      .int()
      .nonnegative()
      .default(50),

   // Creator on-chain metadata staleness — how old a cached metadata read can
   // be before the sync service re-fetches it (#986).
   METADATA_STALENESS_THRESHOLD_MS: z.coerce
      .number()
      .int()
      .positive()
      .default(10 * 60 * 1000), // 10 minutes

   // Indexer feature flags
   ENABLE_INDEXER_DEDUPE: booleanCoerce.default(true),
   ENABLE_INDEXER_DLQ: booleanCoerce.default(true),
   ENABLE_INDEXER_CURSOR_STALENESS_WARNING: booleanCoerce.default(true),

   // Leaderboard volume window and cache TTL
   LEADERBOARD_VOLUME_WINDOW_DAYS: z.coerce
      .number()
      .int()
      .positive()
      .default(7),
   LEADERBOARD_VOLUME_CACHE_TTL_SECONDS: z.coerce
      .number()
      .int()
      .positive()
      .default(300),
});
