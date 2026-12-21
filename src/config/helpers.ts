import { z } from 'zod';

/**
 * Coerces boolean environment variable strings correctly.
 *
 * Zod's default z.coerce.boolean() returns true for any non-empty string,
 * including "false" and "0". This helper maps the conventional env-var
 * spellings ("true"/"1" → true, "false"/"0" → false) before coercion.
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
 * Treats blank strings as absent (undefined) so callers can write
 * `VAR=` in .env to leave an optional field unset.
 */
export const optionalNonEmptyString = z.preprocess(val => {
   if (typeof val === 'string' && val.trim().length === 0) {
      return undefined;
   }
   return val;
}, z.string().min(1).optional());
