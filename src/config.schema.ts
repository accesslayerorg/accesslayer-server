import { z } from 'zod';
import { serverSchema } from './config/server.schema';
import { authSchema } from './config/auth.schema';
import { databaseSchema } from './config/database.schema';
import { redisSchema } from './config/redis.schema';
import { servicesSchema } from './config/services.schema';
import { stellarSchema } from './config/stellar.schema';
import { protocolSchema } from './config/protocol.schema';
import { indexerSchema } from './config/indexer.schema';
import { jobsSchema } from './config/jobs.schema';
import { observabilitySchema } from './config/observability.schema';

/**
 * Centralized Zod schema for all environment variables.
 *
 * Configuration Source Precedence (highest to lowest):
 * 1. Environment Variables (.env file or system environment)
 * 2. Schema Defaults (defined in domain sub-schemas under src/config/)
 * 3. Validation Failure (startup fails if a required field is missing)
 *
 * Domain sub-schemas:
 *   src/config/server.schema.ts       — HTTP server, URLs, body limits
 *   src/config/auth.schema.ts         — JWT, Google OAuth, VAPID
 *   src/config/database.schema.ts     — PostgreSQL connection and pool
 *   src/config/redis.schema.ts        — Redis connection and cache
 *   src/config/services.schema.ts     — Gmail, Cloudinary, Paystack, Pinata
 *   src/config/stellar.schema.ts      — Stellar network, Soroban, contracts
 *   src/config/protocol.schema.ts     — Trading rules, referrals, governance
 *   src/config/indexer.schema.ts      — Indexer pipeline and leaderboard
 *   src/config/jobs.schema.ts         — Background jobs and cron schedules
 *   src/config/observability.schema.ts — Logging, SSE, webhooks, query cost
 *
 * Extracted into its own module so tests can validate the schema in isolation
 * (via `.safeParse()`) without triggering the eager `envSchema.parse(process.env)`
 * side-effect in `config.ts`.
 *
 * See docs/configuration.md for complete documentation.
 * See docs/CONFIG_SOURCE_PRECEDENCE.md for visual reference.
 * See docs/ENVIRONMENT_VARIABLES.md for the full variable reference.
 */
export const envSchema = serverSchema
   .merge(authSchema)
   .merge(databaseSchema)
   .merge(redisSchema)
   .merge(servicesSchema)
   .merge(stellarSchema)
   .merge(protocolSchema)
   .merge(indexerSchema)
   .merge(jobsSchema)
   .merge(observabilitySchema)
   .passthrough()
   .catchall(z.any())
   .superRefine((data, ctx) => {
      if (data.MODE === 'production' && data.STELLAR_NETWORK === 'testnet') {
         ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: ['STELLAR_NETWORK'],
            message:
               'STELLAR_NETWORK should be "mainnet" when MODE is "production"',
         });
      }
   });
