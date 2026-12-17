import { z } from 'zod';

/**
 * Coerces boolean environment variable strings correctly.
 *
 * Zod's default z.coerce.boolean() returns true for any non-empty string,
 * including "false" and "0", which is usually not what we want for .env files.
 * This helper treats "true"/"1" as true, "false"/"0" as false, and passes
 * through actual booleans unchanged.
 */
export const booleanCoerce = z.preprocess(val => {
   if (typeof val === 'string') {
      const lower = val.toLowerCase();
      if (lower === 'true' || lower === '1') return true;
      if (lower === 'false' || lower === '0') return false;
   }
   return val;
}, z.coerce.boolean());

/**
 * Treats empty or whitespace-only strings as undefined so that optional
 * variables set to an empty value in .env are handled gracefully.
 */
export const optionalNonEmptyString = z.preprocess(val => {
   if (typeof val === 'string' && val.trim().length === 0) {
      return undefined;
   }
   return val;
}, z.string().min(1).optional());
