import { z } from 'zod';
import { booleanCoerce, optionalNonEmptyString } from './helpers';

/**
 * Application core: server runtime, API flags, body limits, and PII scrubbing.
 */
export const appSchema = z.object({
   PORT: z.coerce.number().default(3000),
   MODE: z
      .enum(['development', 'production', 'test'])
      .default('development'),
   NODE_ID: z.string().default('node-local'),

   // URLs
   BACKEND_URL: z.string().url(),
   FRONTEND_URL: z
      .string()
      .url('FRONTEND_URL must be a valid URL')
      .min(1, 'FRONTEND_URL is required'),
   // Public origin of the website, used for absolute sitemap and robots.txt URLs
   PUBLIC_SITE_URL: z
      .string()
      .url('PUBLIC_SITE_URL must be a valid URL')
      .min(1, 'PUBLIC_SITE_URL is required'),

   ENABLE_RESPONSE_TIMING: booleanCoerce.default(true),
   API_VERSION: z.string().default('1.0.0'),
   ENABLE_API_VERSION_HEADER: booleanCoerce.default(true),
   ENABLE_SCHEMA_VERSION_HEADER: booleanCoerce.default(true),
   ENABLE_REQUEST_LOGGING: booleanCoerce.default(true),

   // Request body size limits (see docs/body-size-limits.md).
   // Accepts any size string understood by the `bytes` package used
   // internally by body-parser (e.g. '100kb', '1mb', '10mb').
   BODY_SIZE_LIMIT_DEFAULT: z.string().min(1).default('10mb'),
   BODY_SIZE_LIMIT_AUTH: optionalNonEmptyString,
   BODY_SIZE_LIMIT_ADMIN: optionalNonEmptyString,
   BODY_SIZE_LIMIT_CREATORS: optionalNonEmptyString,

   // Slow request threshold (#754): warn-level log for requests exceeding this duration
   SLOW_REQUEST_THRESHOLD_MS: z.coerce
      .number()
      .int()
      .positive()
      .default(2000),

   // PII scrubbing (src/lib/scrub.ts). Extra comma-separated field names
   // are redacted from logs and error reports in addition to the defaults.
   SCRUB_EXTRA_FIELDS: z.string().default(''),
   // Keys the wallet-address salt. Unset means a random per-process key,
   // so hashed wallets only correlate within one process lifetime.
   SCRUB_WALLET_HASH_SECRET: optionalNonEmptyString,
   // How often the wallet-address salt rotates.
   SCRUB_WALLET_SALT_ROTATION_DAYS: z.coerce.number().positive().default(7),
});
