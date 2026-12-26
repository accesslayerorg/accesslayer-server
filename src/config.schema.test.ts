/**
 * src/config.schema.test.ts
 *
 * Structural tests for the domain sub-schemas and the composed envSchema.
 *
 * Goals:
 *   1. Every key in .env.example is present in envSchema (sync guard).
 *   2. Every domain sub-schema parses correctly given only the minimum
 *      required fields, confirming defaults are intact.
 *   3. Each sub-schema rejects obviously invalid values, confirming
 *      validation messages name the offending variable.
 */

import * as fs from 'fs';
import * as path from 'path';
import { envSchema } from './config.schema';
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

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

/**
 * Parse .env.example and return all variable names — both uncommented ones
 * and commented-out optional ones (lines like `# VAR=value`).
 */
function readEnvExampleKeys(): string[] {
   const examplePath = path.resolve(__dirname, '..', '.env.example');
   const contents = fs.readFileSync(examplePath, 'utf-8');
   const keys: string[] = [];
   for (const line of contents.split('\n')) {
      const trimmed = line.trim();
      if (!trimmed) continue;
      // Strip leading `#` and optional whitespace to surface commented-out vars
      const withoutComment = trimmed.replace(/^#+\s*/, '');
      const eq = withoutComment.indexOf('=');
      if (eq === -1) continue;
      const rawKey = withoutComment.slice(0, eq).trim();
      // Accept only ALL_CAPS_WITH_UNDERSCORES identifiers
      if (/^[A-Z][A-Z0-9_]+$/.test(rawKey)) keys.push(rawKey);
   }
   return [...new Set(keys)];
}

/** Return the shape keys of a Zod object schema (handles ZodEffects wrappers). */
function schemaKeys(schema: { _def?: { shape?: () => Record<string, unknown>; schema?: { _def?: { shape?: () => Record<string, unknown> } } } }): string[] {
   // Unwrap superRefine / ZodEffects
   let inner = schema;
   while (inner._def?.schema) {
      inner = inner._def.schema as typeof schema;
   }
   const shape = inner._def?.shape?.();
   return shape ? Object.keys(shape) : [];
}

// ---------------------------------------------------------------------------
// Minimum valid environment for the full composed schema
// ---------------------------------------------------------------------------

const BASE_ENV = {
   PORT: '3000',
   MODE: 'development',
   DATABASE_URL: 'postgresql://localhost:5432/test',
   GMAIL_USER: 'test@example.com',
   GMAIL_APP_PASSWORD: 'secret',
   GOOGLE_CLIENT_ID: 'google-id',
   GOOGLE_CLIENT_SECRET: 'google-secret',
   BACKEND_URL: 'http://localhost:3000',
   FRONTEND_URL: 'http://localhost:5173',
   PUBLIC_SITE_URL: 'https://accesslayer.example',
   CLOUDINARY_CLOUD_NAME: 'cloud',
   CLOUDINARY_API_KEY: 'api-key',
   CLOUDINARY_API_SECRET: 'api-secret',
   PAYSTACK_SECRET_KEY: 'pk-secret',
   APP_SECRET: 'accesslayer_default_development_secret_key_32_bytes_long',
};

// ---------------------------------------------------------------------------
// .env.example sync guard
// ---------------------------------------------------------------------------

describe('.env.example sync', () => {
   /**
    * Keys that are intentionally present in .env.example but absent from the
    * composed envSchema (infrastructure-only or script-only variables that the
    * application never reads at runtime).
    */
   const ENV_EXAMPLE_ONLY = new Set([
      'BACKFILL_EVENT_SOURCE_URL', // scripts/backfill.ts only — not read by the app
   ]);

   /**
    * Keys that are intentionally present in the schemas but omitted from
    * .env.example because they are purely internal tunables with safe defaults
    * that operators are unlikely to need.  Add a key here only with a comment
    * explaining why it is excluded; prefer adding it to .env.example instead.
    */
   const SCHEMA_ONLY: Set<string> = new Set([]);

   it('every uncommented variable in .env.example is present in envSchema', () => {
      const exampleKeys = readEnvExampleKeys();
      const composedKeys = new Set(schemaKeys(envSchema as Parameters<typeof schemaKeys>[0]));

      const missing = exampleKeys.filter(
         k => !composedKeys.has(k) && !ENV_EXAMPLE_ONLY.has(k)
      );

      if (missing.length > 0) {
         throw new Error(
            `.env.example contains variables not found in envSchema:\n  ${missing.join('\n  ')}\n` +
            'Add them to the appropriate domain sub-schema under src/config/.'
         );
      }
   });

   it('every envSchema variable is present in .env.example', () => {
      const exampleKeys = new Set(readEnvExampleKeys());
      const composedKeys = schemaKeys(envSchema as Parameters<typeof schemaKeys>[0]);

      const missing = composedKeys.filter(
         k => !exampleKeys.has(k) && !SCHEMA_ONLY.has(k)
      );

      if (missing.length > 0) {
         throw new Error(
            `envSchema contains variables not found in .env.example:\n  ${missing.join('\n  ')}\n` +
            'Add them (with a default or as a comment) to .env.example, or add to SCHEMA_ONLY with a reason.'
         );
      }
   });
});

// ---------------------------------------------------------------------------
// Domain sub-schema tests
// ---------------------------------------------------------------------------

describe('server schema', () => {
   it('applies defaults for all optional fields', () => {
      const result = serverSchema.parse({
         BACKEND_URL: 'http://localhost:3000',
         FRONTEND_URL: 'http://localhost:5173',
         PUBLIC_SITE_URL: 'https://example.com',
      });
      expect(result.PORT).toBe(3000);
      expect(result.MODE).toBe('development');
      expect(result.API_VERSION).toBe('1.0.0');
      expect(result.BODY_SIZE_LIMIT_DEFAULT).toBe('10mb');
      expect(result.SLOW_REQUEST_THRESHOLD_MS).toBe(2000);
   });

   it('rejects an invalid FRONTEND_URL and names the variable in the error', () => {
      const res = serverSchema.safeParse({
         BACKEND_URL: 'http://localhost:3000',
         FRONTEND_URL: 'not-a-url',
         PUBLIC_SITE_URL: 'https://example.com',
      });
      expect(res.success).toBe(false);
      if (!res.success) {
         const paths = res.error.issues.map(i => i.path.join('.'));
         expect(paths).toContain('FRONTEND_URL');
      }
   });
});

describe('auth schema', () => {
   it('applies JWT defaults', () => {
      const result = authSchema.parse({
         GOOGLE_CLIENT_ID: 'id',
         GOOGLE_CLIENT_SECRET: 'secret',
      });
      expect(result.JWT_ISSUER).toBe('accesslayer-server');
      expect(result.JWT_ACCESS_TOKEN_TTL_SECONDS).toBe(900);
      expect(result.NODE_ID).toBe('node-local');
   });

   it('rejects a JWT_SECRET shorter than 32 characters', () => {
      const res = authSchema.safeParse({
         GOOGLE_CLIENT_ID: 'id',
         GOOGLE_CLIENT_SECRET: 'secret',
         JWT_SECRET: 'tooshort',
      });
      expect(res.success).toBe(false);
      if (!res.success) {
         const paths = res.error.issues.map(i => i.path.join('.'));
         expect(paths).toContain('JWT_SECRET');
      }
   });
});

describe('database schema', () => {
   it('requires DATABASE_URL', () => {
      const res = databaseSchema.safeParse({});
      expect(res.success).toBe(false);
      if (!res.success) {
         const paths = res.error.issues.map(i => i.path.join('.'));
         expect(paths).toContain('DATABASE_URL');
      }
   });

   it('applies pool defaults', () => {
      const result = databaseSchema.parse({ DATABASE_URL: 'postgresql://localhost/test' });
      expect(result.DB_QUERY_TIMEOUT_MS).toBe(5000);
      expect(result.DB_POOL_WAIT_WARN_MS).toBe(2000);
      expect(result.DB_POOL_WAIT_ERROR_MS).toBe(5000);
   });
});

describe('redis schema', () => {
   it('defaults to localhost Redis with cache enabled', () => {
      const result = redisSchema.parse({});
      expect(result.REDIS_URL).toBe('redis://localhost:6379');
      expect(result.ENABLE_REDIS_CACHE).toBe(true);
   });

   it('coerces ENABLE_REDIS_CACHE=false correctly', () => {
      const result = redisSchema.parse({ ENABLE_REDIS_CACHE: 'false' });
      expect(result.ENABLE_REDIS_CACHE).toBe(false);
   });
});

describe('services schema', () => {
   const BASE_SERVICES = {
      GMAIL_USER: 'u@example.com',
      GMAIL_APP_PASSWORD: 'pw',
      CLOUDINARY_CLOUD_NAME: 'cloud',
      CLOUDINARY_API_KEY: 'key',
      CLOUDINARY_API_SECRET: 'secret',
      PAYSTACK_SECRET_KEY: 'sk',
   };

   it('requires CLOUDINARY_CLOUD_NAME and names it in the error', () => {
      const res = servicesSchema.safeParse({ ...BASE_SERVICES, CLOUDINARY_CLOUD_NAME: '' });
      expect(res.success).toBe(false);
      if (!res.success) {
         const paths = res.error.issues.map(i => i.path.join('.'));
         expect(paths).toContain('CLOUDINARY_CLOUD_NAME');
      }
   });

   it('treats blank PAYSTACK_PUBLIC_KEY as unset', () => {
      const result = servicesSchema.parse({ ...BASE_SERVICES, PAYSTACK_PUBLIC_KEY: '' });
      expect(result.PAYSTACK_PUBLIC_KEY).toBeUndefined();
   });

   it('defaults PINATA_GATEWAY_URL', () => {
      const result = servicesSchema.parse(BASE_SERVICES);
      expect(result.PINATA_GATEWAY_URL).toBe('https://gateway.pinata.cloud/ipfs');
   });

   it('validates CIRCUIT_BREAKER_ALERT_WEBHOOK_URL in both schemas', () => {
      const blank = servicesSchema.parse({
         ...BASE_SERVICES,
         CIRCUIT_BREAKER_ALERT_WEBHOOK_URL: '',
      });
      expect(blank.CIRCUIT_BREAKER_ALERT_WEBHOOK_URL).toBeUndefined();

      const validUrl = 'https://admin.example.com/hooks/circuit-breaker';
      expect(
         servicesSchema.parse({
            ...BASE_SERVICES,
            CIRCUIT_BREAKER_ALERT_WEBHOOK_URL: validUrl,
         }).CIRCUIT_BREAKER_ALERT_WEBHOOK_URL
      ).toBe(validUrl);
      expect(
         envSchema.parse({ ...BASE_ENV, CIRCUIT_BREAKER_ALERT_WEBHOOK_URL: validUrl })
            .CIRCUIT_BREAKER_ALERT_WEBHOOK_URL
      ).toBe(validUrl);

      expect(
         servicesSchema.safeParse({
            ...BASE_SERVICES,
            CIRCUIT_BREAKER_ALERT_WEBHOOK_URL: '   ',
         }).success
      ).toBe(true);
   });
});

describe('stellar schema', () => {
   it('defaults to testnet URLs', () => {
      const result = stellarSchema.parse({});
      expect(result.STELLAR_NETWORK).toBe('testnet');
      expect(result.STELLAR_HORIZON_URL).toBe('https://horizon-testnet.stellar.org');
      expect(result.STELLAR_SOROBAN_RPC_URL).toBe('https://soroban-testnet.stellar.org');
   });

   it('rejects an unknown STELLAR_NETWORK value', () => {
      const res = stellarSchema.safeParse({ STELLAR_NETWORK: 'devnet' });
      expect(res.success).toBe(false);
      if (!res.success) {
         const paths = res.error.issues.map(i => i.path.join('.'));
         expect(paths).toContain('STELLAR_NETWORK');
      }
   });

   it('applies Soroban submit defaults', () => {
      const result = stellarSchema.parse({});
      expect(result.SOROBAN_SUBMIT_MAX_ATTEMPTS).toBe(3);
      expect(result.SOROBAN_POLL_TIMEOUT_MS).toBe(120000);
   });

   it('applies circuit-breaker global defaults', () => {
      const result = stellarSchema.parse({});
      expect(result.CIRCUIT_BREAKER_FAILURE_THRESHOLD).toBe(5);
      expect(result.CIRCUIT_BREAKER_COOLDOWN_SECONDS).toBe(30);
   });
});

describe('protocol schema', () => {
   it('applies all defaults', () => {
      const result = protocolSchema.parse({});
      expect(result.LOCKUP_DURATION_SECONDS).toBe(0);
      expect(result.REVENUE_DISTRIBUTION_CYCLE_DAYS).toBe(7);
      expect(result.REFERRAL_REWARD_BPS).toBe(500);
      expect(result.KEY_SUNSET_INACTIVITY_THRESHOLD_DAYS).toBe(30);
      expect(result.ORDER_KEEPER_PROFIT_MARGIN_BPS).toBe(1000);
      expect(result.FLASH_LOAN_VIOLATION_THRESHOLD).toBe(3);
      expect(result.PROTOCOL_ESCAPE_DELAY_LEDGERS).toBe(17280);
   });

   it('coerces FLASH_LOAN_AUTO_SUSPEND_ENABLED string correctly', () => {
      const result = protocolSchema.parse({ FLASH_LOAN_AUTO_SUSPEND_ENABLED: 'false' });
      expect(result.FLASH_LOAN_AUTO_SUSPEND_ENABLED).toBe(false);
   });

   it('rejects KEY_PRICE_VELOCITY_WINDOW_SIZE above 500', () => {
      const res = protocolSchema.safeParse({ KEY_PRICE_VELOCITY_WINDOW_SIZE: '501' });
      expect(res.success).toBe(false);
      if (!res.success) {
         const paths = res.error.issues.map(i => i.path.join('.'));
         expect(paths).toContain('KEY_PRICE_VELOCITY_WINDOW_SIZE');
      }
   });
});

describe('indexer schema', () => {
   it('applies all defaults', () => {
      const result = indexerSchema.parse({});
      expect(result.INDEXER_JITTER_FACTOR).toBe(0.1);
      expect(result.BACKGROUND_JOB_LOCK_TTL_MS).toBe(300000);
      expect(result.SLOW_QUERY_THRESHOLD_MS).toBe(500);
      expect(result.ENABLE_INDEXER_DEDUPE).toBe(true);
      expect(result.LEADERBOARD_VOLUME_WINDOW_DAYS).toBe(7);
   });

   it('rejects INDEXER_JITTER_FACTOR above 1', () => {
      const res = indexerSchema.safeParse({ INDEXER_JITTER_FACTOR: '1.5' });
      expect(res.success).toBe(false);
      if (!res.success) {
         const paths = res.error.issues.map(i => i.path.join('.'));
         expect(paths).toContain('INDEXER_JITTER_FACTOR');
      }
   });
});

describe('jobs schema', () => {
   it('applies all defaults', () => {
      const result = jobsSchema.parse({});
      expect(result.OWNERSHIP_SNAPSHOT_CLEANUP_ENABLED).toBe(false);
      expect(result.OWNERSHIP_SNAPSHOT_CLEANUP_DRY_RUN).toBe(true);
      expect(result.PRICE_HISTORY_CLEANUP_ENABLED).toBe(true);
      expect(result.TWAP_COMPUTATION_ENABLED).toBe(true);
      expect(result.TWAP_MIN_OBSERVATIONS).toBe(3);
      expect(result.GOVERNANCE_SYNC_ENABLED).toBe(false);
      expect(result.CAMPAIGN_CRON_ENABLED).toBe(true);
      expect(result.RETENTION_DRY_RUN).toBe(true);
      expect(result.PARTITION_MANAGER_ENABLED).toBe(true);
   });

   it('rejects SESSION_ANOMALY_UNUSUAL_HOUR_START above 23', () => {
      const res = jobsSchema.safeParse({ SESSION_ANOMALY_UNUSUAL_HOUR_START: '24' });
      expect(res.success).toBe(false);
      if (!res.success) {
         const paths = res.error.issues.map(i => i.path.join('.'));
         expect(paths).toContain('SESSION_ANOMALY_UNUSUAL_HOUR_START');
      }
   });
});

describe('observability schema', () => {
   it('applies all defaults', () => {
      const result = observabilitySchema.parse({});
      expect(result.ENABLE_RESPONSE_TIMING).toBe(true);
      expect(result.ENABLE_REQUEST_LOGGING).toBe(true);
      expect(result.QUERY_COST_BUDGET).toBe(200);
      expect(result.SSE_HEARTBEAT_INTERVAL_MS).toBe(15000);
      expect(result.ORACLE_STALENESS_THRESHOLD_MS).toBe(300_000);
      expect(result.SCRUB_EXTRA_FIELDS).toBe('');
      expect(result.SCRUB_WALLET_SALT_ROTATION_DAYS).toBe(7);
   });

   it('treats blank TRACE_ID_TRUSTED_TOKEN as unset', () => {
      const result = observabilitySchema.parse({ TRACE_ID_TRUSTED_TOKEN: '' });
      expect(result.TRACE_ID_TRUSTED_TOKEN).toBeUndefined();
   });
});

// ---------------------------------------------------------------------------
// Composed schema cross-field validation
// ---------------------------------------------------------------------------

describe('composed envSchema cross-field validation', () => {
   it('rejects production MODE with testnet STELLAR_NETWORK', () => {
      const res = envSchema.safeParse({ ...BASE_ENV, MODE: 'production', STELLAR_NETWORK: 'testnet' });
      expect(res.success).toBe(false);
      if (!res.success) {
         const issue = res.error.issues.find(
            i => i.path.includes('STELLAR_NETWORK') && i.message.includes('mainnet')
         );
         expect(issue).toBeDefined();
      }
   });

   it('accepts production MODE with mainnet STELLAR_NETWORK', () => {
      const res = envSchema.safeParse({ ...BASE_ENV, MODE: 'production', STELLAR_NETWORK: 'mainnet' });
      expect(res.success).toBe(true);
   });

   it('composed defaults match what the original monolithic schema produced', () => {
      const result = envSchema.parse(BASE_ENV);
      // Server
      expect(result.PORT).toBe(3000);
      expect(result.API_VERSION).toBe('1.0.0');
      expect(result.BODY_SIZE_LIMIT_DEFAULT).toBe('10mb');
      // Auth
      expect(result.JWT_ISSUER).toBe('accesslayer-server');
      expect(result.JWT_ACCESS_TOKEN_TTL_SECONDS).toBe(900);
      // Database
      expect(result.DB_QUERY_TIMEOUT_MS).toBe(5000);
      // Redis
      expect(result.REDIS_URL).toBe('redis://localhost:6379');
      // Services
      expect(result.PINATA_GATEWAY_URL).toBe('https://gateway.pinata.cloud/ipfs');
      // Stellar
      expect(result.STELLAR_NETWORK).toBe('testnet');
      expect(result.SOROBAN_SUBMIT_MAX_ATTEMPTS).toBe(3);
      expect(result.CIRCUIT_BREAKER_FAILURE_THRESHOLD).toBe(5);
      // Protocol
      expect(result.REVENUE_DISTRIBUTION_CYCLE_DAYS).toBe(7);
      expect(result.FLASH_LOAN_VIOLATION_THRESHOLD).toBe(3);
      expect(result.PROTOCOL_ESCAPE_DELAY_LEDGERS).toBe(17280);
      // Indexer
      expect(result.INDEXER_JITTER_FACTOR).toBe(0.1);
      expect(result.LEADERBOARD_VOLUME_CACHE_TTL_SECONDS).toBe(300);
      // Jobs
      expect(result.TWAP_MIN_OBSERVATIONS).toBe(3);
      expect(result.CAMPAIGN_QUALIFICATION_BATCH_SIZE).toBe(100);
      // Observability
      expect(result.QUERY_COST_BUDGET).toBe(200);
      expect(result.SSE_REPLAY_MAX_EVENTS).toBe(100);
      expect(result.ORACLE_CACHE_TTL_MS).toBe(30_000);
   });
});
