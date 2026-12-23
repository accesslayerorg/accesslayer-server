import { randomUUID } from 'crypto';
import { z } from 'zod';
import { getRedis } from '../../utils/redis.utils';
import { parseJsonListItems } from '../../utils/safe-json.utils';
import { envConfig } from '../../config';
import { ConflictError, ServiceUnavailableError } from '../../errors/app-error';
import {
   Subscription,
   SubscriptionTopic,
   SUBSCRIPTION_KEY_PREFIX,
   CURSOR_KEY_PREFIX,
   THROTTLED_KEY_PREFIX,
   CONNECTION_COUNT_KEY_PREFIX,
   WALLET_SUBSCRIPTIONS_KEY_PREFIX,
} from './subscription.types';

const SUBSCRIPTION_TTL_S = Math.floor(envConfig.SSE_SUBSCRIPTION_TTL_MS / 1000);
const MAX_SUBSCRIPTIONS = envConfig.SSE_MAX_SUBSCRIPTIONS_PER_WALLET;
const THROTTLE_DURATION_S = Math.ceil(
   envConfig.SSE_THROTTLE_DURATION_MS / 1000
);

function subKey(subscriptionId: string): string {
   return `${SUBSCRIPTION_KEY_PREFIX}${subscriptionId}`;
}

function cursorKey(subscriptionId: string): string {
   return `${CURSOR_KEY_PREFIX}${subscriptionId}`;
}

function throttledKey(walletAddress: string): string {
   return `${THROTTLED_KEY_PREFIX}${walletAddress}`;
}

function connectionCountKey(walletAddress: string): string {
   return `${CONNECTION_COUNT_KEY_PREFIX}${walletAddress}`;
}

function walletSubsKey(walletAddress: string): string {
   return `${WALLET_SUBSCRIPTIONS_KEY_PREFIX}${walletAddress}`;
}

function topicSubsKey(topic: string): string {
   return `sse:topic:${topic}`;
}

function generateSubscriptionId(): string {
   return `sub_${randomUUID().replace(/-/g, '').slice(0, 24)}`;
}

export async function createSubscription(
   walletAddress: string,
   topics: SubscriptionTopic[]
): Promise<Subscription> {
   const redis = getRedis();
   if (!redis) {
      throw new ServiceUnavailableError(
         'Subscriptions are temporarily unavailable'
      );
   }

   const walletKey = walletSubsKey(walletAddress);

   const currentCount = await redis.zcard(walletKey);
   if (currentCount >= MAX_SUBSCRIPTIONS) {
      throw new ConflictError('Subscription limit reached');
   }

   const subscriptionId = generateSubscriptionId();
   const now = Date.now();

   const sub: Subscription = {
      subscriptionId,
      walletAddress,
      topics,
      createdAt: now,
   };

   const pipeline = redis.pipeline();

   pipeline.hset(subKey(subscriptionId), {
      walletAddress,
      topics: JSON.stringify(topics),
      createdAt: String(now),
   });

   pipeline.expire(subKey(subscriptionId), SUBSCRIPTION_TTL_S);

   pipeline.zadd(walletKey, now, subscriptionId);
   pipeline.expire(walletKey, SUBSCRIPTION_TTL_S);
   for (const topic of topics)
      pipeline.sadd(topicSubsKey(topic), subscriptionId);

   await pipeline.exec();

   return sub;
}

const SubscriptionTopicSchema = z
   .string()
   .min(1) as z.ZodType<SubscriptionTopic>;

export async function getSubscription(
   subscriptionId: string
): Promise<Subscription | null> {
   const redis = getRedis();
   if (!redis) return null;
   const key = subKey(subscriptionId);
   const data = await redis.hgetall(key);
   if (!data || !data.walletAddress) return null;

   const parsedTopics = parseJsonListItems(
      data.topics ?? '',
      SubscriptionTopicSchema,
      { source: 'redis.subscription.topics', key }
   );
   if (!parsedTopics.validJson) {
      await redis.del(key).catch(() => undefined);
      return null;
   }

   return {
      subscriptionId,
      walletAddress: data.walletAddress,
      topics: parsedTopics.items,
      createdAt: Number(data.createdAt),
   };
}

export async function deleteSubscription(
   subscriptionId: string
): Promise<void> {
   const redis = getRedis();
   if (!redis) return;
   const sub = await getSubscription(subscriptionId);
   if (!sub) return;

   const pipeline = redis.pipeline();
   pipeline.del(subKey(subscriptionId));
   pipeline.del(cursorKey(subscriptionId));
   pipeline.zrem(walletSubsKey(sub.walletAddress), subscriptionId);
   for (const topic of sub.topics)
      pipeline.srem(topicSubsKey(topic), subscriptionId);
   await pipeline.exec();
}

export async function touchSubscription(subscriptionId: string): Promise<void> {
   const redis = getRedis();
   if (!redis) return;
   await redis.expire(subKey(subscriptionId), SUBSCRIPTION_TTL_S);
}

export async function getLastCursor(
   subscriptionId: string
): Promise<string | null> {
   const redis = getRedis();
   if (!redis) return null;
   return redis.get(cursorKey(subscriptionId));
}

export async function saveCursor(
   subscriptionId: string,
   cursor: string
): Promise<void> {
   const redis = getRedis();
   if (!redis) return;
   await redis.set(cursorKey(subscriptionId), cursor);
}

export async function isThrottled(walletAddress: string): Promise<boolean> {
   const redis = getRedis();
   if (!redis) return false;
   const exists = await redis.exists(throttledKey(walletAddress));
   return exists === 1;
}

export async function setThrottled(walletAddress: string): Promise<void> {
   const redis = getRedis();
   if (!redis) return;
   await redis.setex(throttledKey(walletAddress), THROTTLE_DURATION_S, '1');
}

export async function incrementConnectionCount(
   walletAddress: string
): Promise<number> {
   const redis = getRedis();
   if (!redis) return 0;
   const count = await redis.incr(connectionCountKey(walletAddress));
   await redis.expire(connectionCountKey(walletAddress), 60);
   return count;
}

export async function decrementConnectionCount(
   walletAddress: string
): Promise<void> {
   const redis = getRedis();
   if (!redis) return;
   await redis.decr(connectionCountKey(walletAddress));
}

export async function getWalletSubscriptions(
   walletAddress: string
): Promise<Subscription[]> {
   const redis = getRedis();
   if (!redis) return [];
   const ids = await redis.zrange(walletSubsKey(walletAddress), '0', '-1');

   const subs: Subscription[] = [];
   for (const id of ids) {
      const sub = await getSubscription(id);
      if (sub) subs.push(sub);
   }
   return subs;
}

export async function getSubscriptionsByTopic(
   topic: string
): Promise<Subscription[]> {
   const redis = getRedis();
   if (!redis) return [];
   const ids = await redis.smembers(topicSubsKey(topic));
   const subs: Subscription[] = [];

   for (const id of ids) {
      const sub = await getSubscription(id);
      if (!sub) {
         await redis.srem(topicSubsKey(topic), id);
         continue;
      }
      if (sub.topics.includes(topic as SubscriptionTopic)) subs.push(sub);
      else await redis.srem(topicSubsKey(topic), id);
   }

   return subs;
}

export async function pruneExpiredSubscriptions(): Promise<number> {
   const redis = getRedis();
   if (!redis) return 0;
   let pruned = 0;
   let cursor = '0';
   do {
      const [next, walletKeys] = await redis.scan(
         cursor,
         'MATCH',
         `${WALLET_SUBSCRIPTIONS_KEY_PREFIX}*`,
         'COUNT',
         500
      );
      cursor = next;
      for (const wk of walletKeys) {
         const ids = await redis.zrange(wk, '0', '-1');
         for (const id of ids) {
            const exists = await redis.exists(subKey(id));
            if (exists === 0) {
               await redis.zrem(wk, id);
               await redis.del(cursorKey(id));
               let topicCursor = '0';
               do {
                  const [nextTopicCursor, topicKeys] = await redis.scan(
                     topicCursor,
                     'MATCH',
                     'sse:topic:*',
                     'COUNT',
                     500
                  );
                  topicCursor = nextTopicCursor;
                  for (const topicKey of topicKeys)
                     await redis.srem(topicKey, id);
               } while (topicCursor !== '0');
               pruned++;
            }
         }
      }
   } while (cursor !== '0');

   return pruned;
}

/** Rebuild topic indexes during deployment from existing subscription hashes. */
export async function rebuildTopicSubscriptionIndexes(): Promise<number> {
   const redis = getRedis();
   if (!redis) return 0;
   let cursor = '0';
   let indexed = 0;
   do {
      const [next, keys] = await redis.scan(
         cursor,
         'MATCH',
         `${SUBSCRIPTION_KEY_PREFIX}*`,
         'COUNT',
         500
      );
      cursor = next;
      for (const key of keys) {
         const data = await redis.hgetall(key);
         if (!data.walletAddress) continue;
         const id = key.slice(SUBSCRIPTION_KEY_PREFIX.length);
         const parsedTopics = parseJsonListItems(
            data.topics ?? '',
            SubscriptionTopicSchema,
            { source: 'redis.subscription.rebuild_topics', key }
         );
         if (!parsedTopics.validJson) {
            await redis.del(key).catch(() => undefined);
            continue;
         }
         const topics = parsedTopics.items;
         if (topics.length) {
            const pipe = redis.pipeline();
            for (const topic of topics) pipe.sadd(topicSubsKey(topic), id);
            await pipe.exec();
            indexed++;
         }
      }
   } while (cursor !== '0');
   return indexed;
}
