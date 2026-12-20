import { CREATOR_PUBLIC_ROUTE_CACHE_MAX_AGE_SECONDS } from '../../constants/creator-public-cache.constants';
import { logger } from '../../utils/logger.utils';
import { CreatorProfile } from '../../types/profile.types';
import { CreatorListQueryType } from './creators.schemas';
import { buildCreatorFeedCacheKey } from './creators-cache-key.utils';
import { BoundedCache } from '../../utils/bounded-cache';

type CreatorListCacheEntry = {
   creators: CreatorProfile[];
   total: number;
};

type CreatorListCacheStats = {
   hits: number;
   misses: number;
};

const MAX_CREATOR_LIST_CACHE_ENTRIES = 250;
const creatorListCache = new BoundedCache<string, CreatorListCacheEntry>(
   MAX_CREATOR_LIST_CACHE_ENTRIES,
   CREATOR_PUBLIC_ROUTE_CACHE_MAX_AGE_SECONDS.publicRead * 1000,
   () => Date.now(),
   (key, reason, sizeAfter) => {
      logger.debug({
         msg: 'Creator list cache eviction',
         event: 'creator_list_cache_eviction',
         cache_key: key,
         reason,
         cache_size_after: sizeAfter,
         evicted_at: new Date().toISOString(),
      });
   }
);
const creatorListCacheStats: CreatorListCacheStats = {
   hits: 0,
   misses: 0,
};

export function getCreatorListCacheMetrics() {
   return creatorListCache.metrics();
}

function getCreatorListCacheTtlMs(): number {
   return CREATOR_PUBLIC_ROUTE_CACHE_MAX_AGE_SECONDS.publicRead * 1000;
}

function logCreatorListCacheLookup(input: {
   cacheKey: string;
   hit: boolean;
   query: CreatorListQueryType;
}): void {
   if (!logger.isLevelEnabled('debug')) {
      return;
   }

   const totalLookups =
      creatorListCacheStats.hits + creatorListCacheStats.misses;
   const hitRatio =
      totalLookups === 0 ? 0 : creatorListCacheStats.hits / totalLookups;

   logger.debug({
      msg: 'Creator list cache lookup',
      event: 'creator_list_cache_lookup',
      cacheKey: input.cacheKey,
      cacheHit: input.hit,
      cacheHits: creatorListCacheStats.hits,
      cacheMisses: creatorListCacheStats.misses,
      cacheHitRatio: hitRatio,
      ttlMs: getCreatorListCacheTtlMs(),
      limit: input.query.limit,
      offset: input.query.offset,
      sort: input.query.sort,
      order: input.query.order,
      hasSearch: input.query.search !== undefined,
      hasVerifiedFilter: input.query.verified !== undefined,
   });
}

export function getCachedCreatorList(
   query: CreatorListQueryType
): { creators: CreatorProfile[]; total: number } | null {
   const cacheKey = buildCreatorFeedCacheKey(query);
   const cachedEntry = creatorListCache.get(cacheKey);
   if (cachedEntry) {
      creatorListCacheStats.hits += 1;
      logCreatorListCacheLookup({
         cacheKey,
         hit: true,
         query,
      });

      return {
         creators: [...cachedEntry.creators],
         total: cachedEntry.total,
      };
   }

   creatorListCacheStats.misses += 1;
   logCreatorListCacheLookup({
      cacheKey,
      hit: false,
      query,
   });

   return null;
}

export function setCachedCreatorList(
   query: CreatorListQueryType,
   creators: CreatorProfile[],
   total: number
): void {
   const cacheKey = buildCreatorFeedCacheKey(query);
   creatorListCache.set(cacheKey, {
      creators: [...creators],
      total,
   });
}

export function resetCreatorListCache(): void {
   creatorListCache.clear();
   creatorListCacheStats.hits = 0;
   creatorListCacheStats.misses = 0;
}
