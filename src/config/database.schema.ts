import { z } from 'zod';

/**
 * PostgreSQL connection and pool settings.
 */
export const databaseSchema = z.object({
   DATABASE_URL: z
      .string()
      .min(1, 'DATABASE_URL is required in the environment variables'),

   DB_QUERY_TIMEOUT_MS: z.coerce.number().default(5000),
   DB_POOL_WAIT_WARN_MS: z.coerce.number().int().positive().default(2000),
   DB_POOL_WAIT_ERROR_MS: z.coerce.number().int().positive().default(5000),
});
