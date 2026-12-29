import { randomBytes } from 'crypto';

/** Number of random bytes in the suffix (64 bits, rendered as 16 hex chars). */
export const SECURE_ID_RANDOM_BYTES = 8;

const PREFIX_PATTERN = /^[A-Za-z0-9][A-Za-z0-9_-]*$/;

/**
 * Builds a prefixed, collision-resistant identifier from a CSPRNG.
 *
 * Format: `<prefix>-<epochMillis>-<16 lowercase hex chars>`
 *
 * The shape matches the IDs that were previously built with `Math.random()`
 * (`<prefix>-<epochMillis>-<base36>`), so existing IDs keep resolving and
 * IDs still sort roughly by creation time. Only the random suffix changes:
 * it now comes from `crypto.randomBytes`, which is unguessable and makes
 * same-millisecond collisions negligible (1 in 2^64).
 *
 * @param prefix - Human-readable prefix such as `msig`, `tl-fee` or `prop-<keyId>`.
 * @param now - Timestamp source, injectable for tests.
 */
export function generateSecureId(
   prefix: string,
   now: () => number = Date.now
): string {
   if (!PREFIX_PATTERN.test(prefix)) {
      throw new Error(`Invalid ID prefix: "${prefix}"`);
   }
   return `${prefix}-${now()}-${randomBytes(SECURE_ID_RANDOM_BYTES).toString('hex')}`;
}
