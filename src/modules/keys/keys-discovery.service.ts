import { prisma } from '../../utils/prisma.utils';
import { logger } from '../../utils/logger.utils';

/**
 * Keys discovery, leaderboard and global-search services.
 *
 * Issues #901 (discovery), #896 (leaderboard) and #895 (global search) all
 * read the same two facts — per-key 24h volume and current price — from the
 * two read models the indexer maintains: `Trade` (per-trade rows) and
 * `CreatorPriceSnapshot` (current/24hAgo price, upserted per creator).
 *
 * Volume is aggregated from `Trade` rows inside the requested window rather
 * than read from the snapshot, because the snapshot only knows 24h figures
 * and the leaderboard must support 7d and 30d windows too.
 *
 * Caching is an in-process TTL map, mirroring the pattern in
 * `creators.cache.ts` (this deployment has no Redis). The 60s TTL for
 * discovery matches the issue; leaderboard TTLs match their window size.
 * Cache entries are invalidated on new key creation by bumping a generation
 * counter that participates in every cache key.
 */

// ─────────────────────────────────────────────────────────────────────────────
// Cache (generation-keyed TTL map)
// ──────────────────────────────────────────────────────────────────┶��q�^