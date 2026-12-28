import { z } from 'zod';
import { logger } from './logger.utils';

const MAX_LOGGED_ISSUES = 5;

export interface SafeJsonIssueSummary {
   path: string;
   code: string;
}

export interface SafeJsonParseOptions {
   /** Logical origin identifier logged on failure (never dumps raw content). */
   source: string;
   /** Optional cache key or record identifier for diagnostics. */
   key?: string;
   /** Emit structured warning logs on malformed JSON or schema mismatch. */
   logOnFailure?: boolean;
}

export type SafeJsonParseResult<T> =
   | { ok: true; data: T }
   | {
        ok: false;
        reason: 'invalid_json' | 'schema_mismatch';
        issues?: SafeJsonIssueSummary[];
     };

export interface VersionedPayload<T> {
   v: number;
   data: T;
}

function summarizeIssues(issues: z.ZodIssue[]): SafeJsonIssueSummary[] {
   return issues.slice(0, MAX_LOGGED_ISSUES).map(issue => ({
      path: issue.path.join('.'),
      code: issue.code,
   }));
}

function logParseFailure(
   options: SafeJsonParseOptions,
   reason: 'invalid_json' | 'schema_mismatch',
   issues?: SafeJsonIssueSummary[]
): void {
   if (options.logOnFailure === false) {
      return;
   }
   logger.warn(
      {
         type: 'safe_json_parse_failed',
         source: options.source,
         ...(options.key !== undefined ? { key: options.key } : {}),
         reason,
         ...(issues ? { issues } : {}),
      },
      'Rejected malformed or invalid JSON payload'
   );
}

/**
 * Safely parses a JSON string and validates it with a Zod schema.
 * Time: O(n) for JSON parse + schema traversal.
 * Space: O(n) for parsed value (no extra serialization/copying).
 * Never logs the raw input string or rejected values.
 */
export function safeJsonParse<T>(
   raw: string,
   schema: z.ZodType<T>,
   options: SafeJsonParseOptions
): SafeJsonParseResult<T> {
   let parsed: unknown;
   try {
      parsed = JSON.parse(raw);
   } catch {
      logParseFailure(options, 'invalid_json');
      return { ok: false, reason: 'invalid_json' };
   }

   const result = schema.safeParse(parsed);
   if (!result.success) {
      const issues = summarizeIssues(result.error.issues);
      logParseFailure(options, 'schema_mismatch', issues);
      return { ok: false, reason: 'schema_mismatch', issues };
   }

   return { ok: true, data: result.data };
}

/**
 * Wraps a payload with an explicit schema version envelope.
 */
export function wrapVersionedPayload<T>(
   version: number,
   data: T
): VersionedPayload<T> {
   return { v: version, data };
}

/**
 * Builds a Zod schema for a versioned payload envelope `{ v, data }`.
 */
export function createVersionedSchema<T>(
   version: number,
   dataSchema: z.ZodType<T>
): z.ZodType<VersionedPayload<T>> {
   // Zod infers `data` as optional because a generic T may include undefined.
   return z.object({
      v: z.literal(version),
      data: dataSchema,
   }) as z.ZodType<VersionedPayload<T>>;
}

/**
 * Parses and validates a versioned JSON payload `{ v: expectedVersion, data }`.
 * When `allowLegacyUnversioned` is true, falls back to validating raw data
 * against `dataSchema` when the envelope `v` key is absent (for zero-downtime
 * rollouts reading older cache entries).
 */
export function parseVersionedJson<T>(
   raw: string,
   version: number,
   dataSchema: z.ZodType<T>,
   options: SafeJsonParseOptions & { allowLegacyUnversioned?: boolean }
): SafeJsonParseResult<T> {
   let parsed: unknown;
   try {
      parsed = JSON.parse(raw);
   } catch {
      logParseFailure(options, 'invalid_json');
      return { ok: false, reason: 'invalid_json' };
   }

   const versioned = createVersionedSchema(version, dataSchema).safeParse(
      parsed
   );
   if (versioned.success) {
      return { ok: true, data: versioned.data.data };
   }

   const hasVersionField =
      typeof parsed === 'object' &&
      parsed !== null &&
      !Array.isArray(parsed) &&
      'v' in parsed;

   if (options.allowLegacyUnversioned && !hasVersionField) {
      const legacy = dataSchema.safeParse(parsed);
      if (legacy.success) {
         return { ok: true, data: legacy.data };
      }
      const issues = summarizeIssues(legacy.error.issues);
      logParseFailure(options, 'schema_mismatch', issues);
      return { ok: false, reason: 'schema_mismatch', issues };
   }

   const issues = summarizeIssues(versioned.error.issues);
   logParseFailure(options, 'schema_mismatch', issues);
   return { ok: false, reason: 'schema_mismatch', issues };
}

/**
 * Parses a JSON array and validates each element independently so a single
 * malformed entry does not fail the entire list operation.
 * Time: O(n + m) where n is JSON byte length and m is array length.
 * Space: O(k) where k is the number of valid items retained.
 */
export function parseJsonListItems<T>(
   raw: string,
   itemSchema: z.ZodType<T>,
   options: SafeJsonParseOptions
): { items: T[]; skippedCount: number; validJson: boolean } {
   let parsed: unknown;
   try {
      parsed = JSON.parse(raw);
   } catch {
      logParseFailure(options, 'invalid_json');
      return { items: [], skippedCount: 0, validJson: false };
   }

   if (!Array.isArray(parsed)) {
      logParseFailure(options, 'schema_mismatch', [
         { path: '', code: 'invalid_type' },
      ]);
      return { items: [], skippedCount: 0, validJson: false };
   }

   const items: T[] = [];
   let skippedCount = 0;
   for (let i = 0; i < parsed.length; i += 1) {
      const check = itemSchema.safeParse(parsed[i]);
      if (check.success) {
         items.push(check.data);
      } else {
         skippedCount += 1;
      }
   }

   if (skippedCount > 0 && options.logOnFailure !== false) {
      logger.warn(
         {
            type: 'safe_json_list_items_skipped',
            source: options.source,
            ...(options.key !== undefined ? { key: options.key } : {}),
            skippedCount,
            totalCount: parsed.length,
         },
         'Skipped invalid entries while parsing JSON list'
      );
   }

   return { items, skippedCount, validJson: true };
}
