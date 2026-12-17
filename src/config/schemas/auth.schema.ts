import { z } from 'zod';
import { optionalNonEmptyString } from './helpers';

/**
 * Authentication and security: application secret, JWT, Google OAuth,
 * Stellar SEP-10 auth, and distributed tracing tokens.
 */
export const authSchema = z.object({
   APP_SECRET: z
      .string()
      .min(32, 'APP_SECRET should be at least 32 characters')
      .default('accesslayer_default_development_secret_key_32_bytes_long'),

   // JWT auth
   JWT_SECRET: z
      .string()
      .min(32, 'JWT_SECRET should be at least 32 characters')
      .default('accesslayer_default_development_jwt_secret_key_32_bytes'),
   JWT_ISSUER: z.string().default('accesslayer-server'),
   JWT_EXPIRES_IN: z.string().default('15m'),
   JWT_ACCESS_TOKEN_TTL_SECONDS: z.coerce
      .number()
      .int()
      .positive()
      .default(900),

   // Google OAuth
   GOOGLE_CLIENT_ID: z
      .string()
      .min(1, 'GOOGLE_CLIENT_ID is required for Google OAuth'),
   GOOGLE_CLIENT_SECRET: z
      .string()
      .min(1, 'GOOGLE_CLIENT_SECRET is required for Google OAuth'),

   // Stellar auth — optional server keypair secret used for SEP-10 challenge
   // signing. When absent the server falls back to an ephemeral random keypair.
   STELLAR_AUTH_SECRET: optionalNonEmptyString,

   // Distributed tracing
   // Shared secret trusted internal callers present in the
   // `x-internal-service-token` header to have their incoming
   // `X-Trace-Id` header honored instead of a freshly generated one.
   // Left unset by default, so no caller is trusted unless configured.
   TRACE_ID_TRUSTED_TOKEN: optionalNonEmptyString,
   INTERNAL_SERVICE_KEY: optionalNonEmptyString,
});
