/**
 * Cache settings for the public activity feed endpoint.
 *
 * Defines HTTP caching behavior for paginated, filterable activity feed
 * responses while balancing freshness against database load.
 */
import { PUBLIC_ENDPOINT_CACHE_SECONDS } from './public-endpoint-cache.constants';

/**
 * Max-age (seconds) for activity feed responses.
 * A 2-minute (`short`) TTL balances feed freshness with database offload.
 */
export const ACTIVITY_FEED_CACHE_MAX_AGE_SECONDS =
   PUBLIC_ENDPOINT_CACHE_SECONDS.short;

/**
 * Shared CDN/shared-cache max-age (seconds) for the activity feed endpoint.
 */
export const ACTIVITY_FEED_SHARED_MAX_AGE_SECONDS =
   ACTIVITY_FEED_CACHE_MAX_AGE_SECONDS;

/**
 * Stale-while-revalidate window (seconds) for background refreshes.
 */
export const ACTIVITY_FEED_STALE_WHILE_REVALIDATE_SECONDS = 60;

/**
 * Stale-if-error window (seconds, 24 hours) for upstream/DB outage resilience.
 */
export const ACTIVITY_FEED_STALE_IF_ERROR_SECONDS = 86_400;

export interface ActivityFeedCachePreset {
   readonly type: 'public';
   readonly maxAge: number;
   readonly sMaxAge: number;
   readonly staleWhileRevalidate: number;
   readonly staleIfError: number;
}

/**
 * Cache control preset for the activity feed endpoint.
 */
export const ACTIVITY_FEED_CACHE_PRESET: ActivityFeedCachePreset = {
   type: 'public',
   maxAge: ACTIVITY_FEED_CACHE_MAX_AGE_SECONDS,
   sMaxAge: ACTIVITY_FEED_SHARED_MAX_AGE_SECONDS,
   staleWhileRevalidate: ACTIVITY_FEED_STALE_WHILE_REVALIDATE_SECONDS,
   staleIfError: ACTIVITY_FEED_STALE_IF_ERROR_SECONDS,
} as const;

export function buildActivityFeedCacheControlHeader(
   preset: ActivityFeedCachePreset = ACTIVITY_FEED_CACHE_PRESET
): string {
   const directives = [
      preset.type,
      `max-age=${preset.maxAge}`,
      `s-maxage=${preset.sMaxAge}`,
      `stale-while-revalidate=${preset.staleWhileRevalidate}`,
      `stale-if-error=${preset.staleIfError}`,
   ];
   return directives.join(', ');
}

/**
 * Full `Cache-Control` header value for the activity feed endpoint.
 */
export const ACTIVITY_FEED_CACHE_CONTROL_HEADER =
   buildActivityFeedCacheControlHeader(ACTIVITY_FEED_CACHE_PRESET);
