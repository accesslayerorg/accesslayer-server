import { z } from 'zod';
import { booleanCoerce, optionalNonEmptyString } from './helpers';

/**
 * HTTP server, runtime mode, API versioning, body-size limits, and core
 * application secrets.
 */
export const serverSchema = z.object({
   PORT: z.coerce.number().default(3000),
   MODE: z
      .enum(['development', 'production', 'test'])
      .default('development'),

   // Public URLs
   BACKEND_URL: z.string().url(),
   FRONTEND_URL: z
      .string()
      .url('FRONTEND_URL must be a valid URL')
      .min(1, 'FRONTEND_URL is required'),
   // Public origin used for absolute sitemap and robots.txt URLs
   PUBLIC_SITE_URL: z
      .string()
      .url('PUBLIC_SITE_URL must be a valid URL')
      .min(1, 'PUBLIC_SITE_URL is required'),

   // API metadata
   API_VERSION: z.string().default('1.0.0'),
   ENABLE_API_VERSION_HEADER: booleanCoerce.default(true),
   ENABLE_SCHEMA_VERSION_HEADER: booleanCoerce.default(true),

   // Core application secret — used for signing operations.
   APP_SECRET: z
      .string()
      .min(32, 'APP_SECRET should be at least 32 characters')
      .default('accesslayer_default_development_secret_key_32_bytes_long'),

   // Request body size limits (see docs/body-size-limits.md).
   // Accepts any size string understood by the `bytes` package used
   // internally by body-parser (e.g. '100kb', '1mb', '10mb').
   BODY_SIZE_LIMIT_DEFAULT: z.string().min(1).default('10mb'),
   BODY_SIZE_LIMIT_AUTH: optionalNonEmptyString,
   BODY_SIZE_LIMIT_ADMIN: optionalNonEmptyString,
   BODY_SIZE_LIMIT_CREATORS: optionalNonEmptyString,

   // Slow request threshold (#754): warn-level log for requests exceeding
   // this duration.
   SLOW_REQUEST_THRESHOLD_MS: z.coerce
      .number()
      .int()
      .positive()
      .default(2000),
});
