/**
 * Verifies that .env.example stays in sync with the composed env schema.
 *
 * The test reads every variable name defined in the flat schema shape and
 * checks that it appears in .env.example, either as a plain assignment
 * (`KEY=value`) or as a commented-out example (`# KEY=`).  This prevents
 * new schema entries from being silently dropped from the reference file.
 *
 * Run with:  pnpm test src/config/schemas/__tests__/env-example-sync.test.ts
 */
import * as fs from 'fs';
import * as path from 'path';
import { envSchema } from '../index';

const ENV_EXAMPLE_PATH = path.resolve(__dirname, '../../../../.env.example');

/**
 * Collect every key name that the composed schema defines explicitly.
 *
 * We only look at the shape of the inner object schema (before the
 * .passthrough()/.catchall() wrappers) so that dynamically passed-through
 * keys from other tools (NODE_ENV set by Jest, etc.) are not checked.
 */
function getSchemaKeys(): string[] {
   // After merging, envSchema is a ZodEffects wrapping a ZodObject.
   // .innerType() unwraps the ZodEffects added by .superRefine().
   const inner = (envSchema as any)._def?.schema ?? (envSchema as any);
   const shape: Record<string, unknown> =
      inner?._def?.shape?.() ??
      inner?._def?.catchallSchema?._def?.schema?._def?.shape?.() ??
      {};
   return Object.keys(shape);
}

function parseEnvExampleKeys(content: string): Set<string> {
   const keys = new Set<string>();
   for (const line of content.split('\n')) {
      // Active assignment:  KEY=value
      const active = line.match(/^([A-Z][A-Z0-9_]*)=/);
      if (active) {
         keys.add(active[1]);
         continue;
      }
      // Commented-out example:  # KEY=value  or  # KEY=
      const commented = line.match(/^#\s*([A-Z][A-Z0-9_]*)=/);
      if (commented) {
         keys.add(commented[1]);
      }
   }
   return keys;
}

describe('.env.example sync', () => {
   let exampleKeys: Set<string>;
   let schemaKeys: string[];

   beforeAll(() => {
      const content = fs.readFileSync(ENV_EXAMPLE_PATH, 'utf-8');
      exampleKeys = parseEnvExampleKeys(content);
      schemaKeys = getSchemaKeys();
   });

   it('.env.example file exists and is readable', () => {
      expect(fs.existsSync(ENV_EXAMPLE_PATH)).toBe(true);
   });

   it('every schema variable appears in .env.example', () => {
      const missing = schemaKeys.filter(key => !exampleKeys.has(key));
      if (missing.length > 0) {
         throw new Error(
            `The following schema variables are missing from .env.example:\n` +
               missing.map(k => `  - ${k}`).join('\n') +
               `\n\nAdd each variable to .env.example (either as KEY=<value> or ` +
               `# KEY=<value> for optional/secret ones) so operators have a ` +
               `complete reference.`
         );
      }
      expect(missing).toHaveLength(0);
   });
});
