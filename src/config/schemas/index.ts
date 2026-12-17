/**
 * Domain-grouped environment schema composition.
 *
 * Each sub-schema covers one concern. This index merges them into the single
 * `envSchema` object used throughout the application, then applies
 * cross-domain validation via `.superRefine()`.
 *
 * Configuration Source Precedence (highest to lowest):
 * 1. Environment variables (.env file or system environment)
 * 2. Schema defaults (defined in each sub-schema with .default())
 * 3. Validation failure (startup fails if a required field is missing)
 *
 * See docs/configuration.md for the full reference.
 * See docs/CONFIG_SOURCE_PRECEDENCE.md for a visual reference.
 */
import { z } from 'zod';
import { appSchema } from './app.schema';
import { authSchema } from './auth.schema';
import { contractsSchema } from './contracts.schema';
import { databaseSchema } from './database.schema';
import { jobsSchema } from './jobs.schema';
import { protocolSchema } from './protocol.schema';
import { servicesSchema } from './services.schema';
import { stellarSchema } from './stellar.schema';

export { booleanCoerce, optionalNonEmptyString } from './helpers';

/**
 * Merged environment schema.
 *
 * `.passthrough()` lets unrecognised keys through so this module stays
 * forward-compatible with variables consumed by other layers (e.g. Prisma,
 * Node internals, CI tooling) without needing to enumerate every one of them.
 */
export const envSchema = appSchema
   .merge(authSchema)
   .merge(databaseSchema)
   .merge(servicesSchema)
   .merge(stellarSchema)
   .merge(contractsSchema)
   .merge(protocolSchema)
   .merge(jobsSchema)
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

/** Inferred type of the validated environment object. */
export type EnvConfig = z.infer<typeof envSchema>;
