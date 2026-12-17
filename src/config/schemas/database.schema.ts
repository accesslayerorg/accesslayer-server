import { z } from 'zod';
import { booleanCoerce } from './helpers';

/**
 * Database and cache: Postgres connection, query tuning, and Redis cache.
 */
export const databaseSchema = z.object({
   DATABASE_URL: z
      .string()
      .min(1, 'DATABASE_URL is required in the environment variables'),
   DB_QUERY_TIMEOUT_MS: z.coerce.number().default(5000),
   DB_POOL_WAIT_WARN_MS: z.coerce.number().int().positive().default(2000),
   DB_POOL_WAIT_ERROR_MS: z.coerce.number().int().positive().default(5000),

   // Redis cache
   REDIS_URL: z.string().default('redis://localhost:6379'),
   ENABLE_REDIS_CACHE: booleanCoerce.default(true),
});
