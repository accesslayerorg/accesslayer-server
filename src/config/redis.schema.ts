import { z } from 'zod';
import { booleanCoerce } from './helpers';

/**
 * Redis connection and cache settings.
 */
export const redisSchema = z.object({
   REDIS_URL: z.string().default('redis://localhost:6379'),
   ENABLE_REDIS_CACHE: booleanCoerce.default(true),
});
