import { z } from 'zod';
import { booleanCoerce, optionalNonEmptyString } from './helpers';

/**
 * Authentication: JWT, Google OAuth, VAPID push keys, and node identity.
 */
export const authSchema = z.object({
   NODE_ID: z.string().default('node-local'),

   // Google OAuth
   GOOGLE_CLIENT_ID: z
      .string()
      .min(1, 'GOOGLE_CLIENT_ID is required for Google OAuth'),
   GOOGLE_CLIENT_SECRET: z
      .string()
      .min(1, 'GOOGLE_CLIENT_SECRET is required for Google OAuth'),

   // JWT
   JWT_SECRET: z
      .string()
      .min(32, 'JWT_SECRET should be at least 32 characters')
      .default('accesslayer_default_development_jwt_secret_key_32_bytes'),
   JWT_ISSUER: z.string().default('accesslayer-server'),
   JWT_AUDIENCE: z.string().default('accesslayer-server'),
   JWT_EXPIRES_IN: z.string().default('15m'),
   JWT_ACCESS_TOKEN_TTL_SECONDS: z.coerce
      .number()
      .int()
      .positive()
      .default(900),

   // Web Push (VAPID) — optional; push notifications are disabled when unset.
   VAPID_PUBLIC_KEY: optionalNonEmptyString,
   VAPID_PRIVATE_KEY: optionalNonEmptyString,
   VAPID_SUBJECT: optionalNonEmptyString,

   // Stellar SEP-10 challenge signing keypair. When absent the server falls
   // back to an ephemeral random keypair.
   STELLAR_AUTH_SECRET: optionalNonEmptyString,

   // Docs visibility (#1224): always on outside production; set to true to
   // expose Swagger UI in production. The JSON spec is always served.
   DOCS_ENABLED: booleanCoerce.default(false),
});
