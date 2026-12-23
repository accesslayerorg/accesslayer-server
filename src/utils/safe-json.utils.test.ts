import { z } from 'zod';
import { logger } from './logger.utils';
import {
   createVersionedSchema,
   parseJsonListItems,
   parseVersionedJson,
   safeJsonParse,
   wrapVersionedPayload,
} from './safe-json.utils';

jest.mock('./logger.utils', () => ({
   logger: {
      warn: jest.fn(),
      error: jest.fn(),
      info: jest.fn(),
      debug: jest.fn(),
   },
}));

const mockedWarn = logger.warn as jest.Mock;

describe('safe-json.utils', () => {
   beforeEach(() => {
      jest.clearAllMocks();
   });

   describe('safeJsonParse', () => {
      const ItemSchema = z.object({
         id: z.string().min(1),
         count: z.number().int().nonnegative(),
      });

      it('parses and returns valid JSON matching the schema', () => {
         const result = safeJsonParse('{"id":"k1","count":3}', ItemSchema, {
            source: 'test.item',
            key: 'item:k1',
         });

         expect(result).toEqual({ ok: true, data: { id: 'k1', count: 3 } });
         expect(mockedWarn).not.toHaveBeenCalled();
      });

      it('rejects malformed JSON and logs source without dumping raw content', () => {
         const secretPayload = '{secret_token_do_not_log';
         const result = safeJsonParse(secretPayload, ItemSchema, {
            source: 'test.malformed',
            key: 'cache:1',
         });

         expect(result).toEqual({ ok: false, reason: 'invalid_json' });
         expect(mockedWarn).toHaveBeenCalledTimes(1);
         const [meta] = mockedWarn.mock.calls[0];
         expect(meta).toMatchObject({
            type: 'safe_json_parse_failed',
            source: 'test.malformed',
            key: 'cache:1',
            reason: 'invalid_json',
         });
         expect(JSON.stringify(meta)).not.toContain('secret_token_do_not_log');
      });

      it('rejects schema mismatch and logs only path/code summaries', () => {
         const result = safeJsonParse(
            '{"id":"","count":"super-secret-value"}',
            ItemSchema,
            { source: 'test.schema', key: 'cache:2' }
         );

         expect(result.ok).toBe(false);
         if (!result.ok) {
            expect(result.reason).toBe('schema_mismatch');
            expect(result.issues).toEqual(
               expect.arrayContaining([
                  expect.objectContaining({ path: 'id' }),
                  expect.objectContaining({ path: 'count' }),
               ])
            );
         }
         const [meta] = mockedWarn.mock.calls[0];
         expect(JSON.stringify(meta)).not.toContain('super-secret-value');
      });

      it('suppresses warning logs when logOnFailure is false', () => {
         const result = safeJsonParse('not-json', ItemSchema, {
            source: 'test.silent',
            logOnFailure: false,
         });
         expect(result.ok).toBe(false);
         expect(mockedWarn).not.toHaveBeenCalled();
      });
   });

   describe('versioned payloads', () => {
      const DataSchema = z.object({ feeBps: z.number().int() });

      it('round-trips a versioned payload', () => {
         const wrapped = wrapVersionedPayload(2, { feeBps: 500 });
         expect(
            createVersionedSchema(2, DataSchema).safeParse(wrapped).success
         ).toBe(true);

         const parsed = parseVersionedJson(
            JSON.stringify(wrapped),
            2,
            DataSchema,
            {
               source: 'cache.fees',
            }
         );
         expect(parsed).toEqual({ ok: true, data: { feeBps: 500 } });
      });

      it('rejects mismatched version envelopes', () => {
         const oldEnvelope = JSON.stringify(
            wrapVersionedPayload(1, { feeBps: 500 })
         );
         const parsed = parseVersionedJson(oldEnvelope, 2, DataSchema, {
            source: 'cache.fees',
            allowLegacyUnversioned: true,
         });
         expect(parsed.ok).toBe(false);
         if (!parsed.ok) {
            expect(parsed.reason).toBe('schema_mismatch');
         }
      });

      it('accepts legacy unversioned payloads only when opted in', () => {
         const raw = JSON.stringify({ feeBps: 250 });

         const strict = parseVersionedJson(raw, 2, DataSchema, {
            source: 'cache.fees',
         });
         expect(strict.ok).toBe(false);

         const lenient = parseVersionedJson(raw, 2, DataSchema, {
            source: 'cache.fees',
            allowLegacyUnversioned: true,
         });
         expect(lenient).toEqual({ ok: true, data: { feeBps: 250 } });
      });
   });

   describe('parseJsonListItems', () => {
      const EntrySchema = z.object({
         id: z.string(),
         score: z.number().finite(),
      });

      it('retains valid entries and skips malformed entries individually', () => {
         const raw = JSON.stringify([
            { id: 'a', score: 10 },
            { id: 123, score: 'bad-secret-entry' },
            null,
            { id: 'b', score: 20 },
         ]);

         const result = parseJsonListItems(raw, EntrySchema, {
            source: 'cache.leaderboard',
            key: 'lb:volume',
         });

         expect(result).toEqual({
            validJson: true,
            skippedCount: 2,
            items: [
               { id: 'a', score: 10 },
               { id: 'b', score: 20 },
            ],
         });
         expect(mockedWarn).toHaveBeenCalledTimes(1);
         const [meta] = mockedWarn.mock.calls[0];
         expect(meta).toMatchObject({
            source: 'cache.leaderboard',
            key: 'lb:volume',
            skippedCount: 2,
            totalCount: 4,
         });
         expect(JSON.stringify(meta)).not.toContain('bad-secret-entry');
      });

      it('returns validJson false for corrupt JSON or non-array payloads', () => {
         expect(
            parseJsonListItems('{bad', EntrySchema, { source: 'list' })
         ).toEqual({ validJson: false, skippedCount: 0, items: [] });

         expect(
            parseJsonListItems('{"not":"array"}', EntrySchema, {
               source: 'list',
            })
         ).toEqual({ validJson: false, skippedCount: 0, items: [] });
      });
   });
});
