/**
 * Re-export shim — kept for backwards compatibility.
 *
 * The authoritative schema now lives in `src/config/schemas/`.
 * All new code should import from there directly:
 *
 *   import { envSchema } from './config/schemas';
 *
 * Existing imports of the form `import { envSchema } from './config.schema'`
 * continue to work without modification.
 */
export { envSchema, booleanCoerce, optionalNonEmptyString } from './config/schemas';
export type { EnvConfig } from './config/schemas';
