#!/usr/bin/env ts-node
/**
 * Generates docs/ENVIRONMENT_VARIABLES.md from the composed env schema.
 *
 * Run:  pnpm docs:env
 *
 * The script introspects each domain sub-schema to produce a Markdown table
 * per section.  Every row is derived from Zod metadata so the doc and the
 * schema stay in sync automatically.
 *
 * Adding a new variable to any sub-schema file will appear here on next run.
 */

import * as fs from 'fs';
import * as path from 'path';
import { z } from 'zod';

// --- import sub-schemas directly so we can iterate by domain --------------- //
import { appSchema } from '../config/schemas/app.schema';
import { authSchema } from '../config/schemas/auth.schema';
import { contractsSchema } from '../config/schemas/contracts.schema';
import { databaseSchema } from '../config/schemas/database.schema';
import { jobsSchema } from '../config/schemas/jobs.schema';
import { protocolSchema } from '../config/schemas/protocol.schema';
import { servicesSchema } from '../config/schemas/services.schema';
import { stellarSchema } from '../config/schemas/stellar.schema';

// ---------------------------------------------------------------------------//
// Types                                                                       //
// ---------------------------------------------------------------------------//

interface FieldMeta {
   name: string;
   type: string;
   required: boolean;
   default: string;
   description: string;
}

interface Section {
   title: string;
   anchor: string;
   schema: z.ZodObject<z.ZodRawShape>;
}

// ---------------------------------------------------------------------------//
// Schema introspection helpers                                                //
// ---------------------------------------------------------------------------//

/**
 * Strips Zod wrapper layers (ZodOptional, ZodDefault, ZodEffects, ZodPreprocess)
 * down to the innermost type.
 */
function unwrap(schema: z.ZodTypeAny): z.ZodTypeAny {
   if (schema instanceof z.ZodOptional) return unwrap(schema.unwrap());
   if (schema instanceof z.ZodDefault) return unwrap(schema._def.innerType);
   if (schema instanceof z.ZodEffects) return unwrap(schema._def.schema);
   return schema;
}

function getTypeName(schema: z.ZodTypeAny): string {
   const inner = unwrap(schema);
   if (inner instanceof z.ZodString) return 'string';
   if (inner instanceof z.ZodNumber) return 'number';
   if (inner instanceof z.ZodBoolean) return 'boolean';
   if (inner instanceof z.ZodEnum) {
      const vals: string[] = inner._def.values;
      return vals.map(v => `\`${v}\``).join(' | ');
   }
   // z.coerce.number() / z.coerce.boolean() produce a ZodEffects wrapping a
   // ZodNumber / ZodBoolean.  By this point `inner` is already unwrapped, so
   // the number/boolean/string checks above will match.  This branch is a
   // catch-all for any remaining wrapper types we don't recognise.
   return 'string';
}

function getDefault(schema: z.ZodTypeAny): string {
   if (schema instanceof z.ZodDefault) {
      const def = schema._def.defaultValue();
      if (def === undefined || def === null) return '—';
      return String(def);
   }
   if (schema instanceof z.ZodEffects) return getDefault(schema._def.schema);
   return '—';
}

function isRequired(schema: z.ZodTypeAny): boolean {
   if (schema instanceof z.ZodDefault) return false;
   if (schema instanceof z.ZodOptional) return false;
   if (schema instanceof z.ZodEffects) return isRequired(schema._def.schema);
   // ZodPreprocess wraps the final validator; check if that is optional/default
   const inner = unwrap(schema);
   if (inner instanceof z.ZodOptional) return false;
   return true;
}

function getDescription(schema: z.ZodTypeAny): string {
   // Zod stores the first .describe() string in _def.description
   const desc: string | undefined = (schema._def as any)?.description;
   if (desc) return desc;

   // Pull message from the first check on ZodString as a fallback
   const inner = unwrap(schema);
   if (inner instanceof z.ZodString) {
      const check = inner._def.checks?.find(
         (c: any) => c.kind === 'min' && c.message
      );
      if (check && (check as any).message) return (check as any).message;
   }
   return '';
}

function extractFields(schema: z.ZodObject<z.ZodRawShape>): FieldMeta[] {
   const shape = schema.shape;
   return Object.entries(shape).map(([name, fieldSchema]) => ({
      name,
      type: getTypeName(fieldSchema as z.ZodTypeAny),
      required: isRequired(fieldSchema as z.ZodTypeAny),
      default: getDefault(fieldSchema as z.ZodTypeAny),
      description: getDescription(fieldSchema as z.ZodTypeAny),
   }));
}

// ---------------------------------------------------------------------------//
// Markdown rendering                                                          //
// ---------------------------------------------------------------------------//

function escape(value: string): string {
   return value.replace(/\|/g, '\\|');
}

function renderTable(fields: FieldMeta[]): string {
   const header =
      '| Variable | Type | Required | Default | Description |\n' +
      '| -------- | ---- | -------- | ------- | ----------- |';

   const rows = fields.map(f => {
      const req = f.required ? 'Yes' : 'No';
      const def = f.default === '—' ? '—' : `\`${escape(f.default)}\``;
      return `| \`${f.name}\` | ${escape(f.type)} | ${req} | ${def} | ${escape(f.description)} |`;
   });

   return [header, ...rows].join('\n');
}

function renderSection(section: Section): string {
   const fields = extractFields(section.schema);
   const table = renderTable(fields);
   return `## ${section.title}\n\n${table}\n`;
}

// ---------------------------------------------------------------------------//
// Document assembly                                                           //
// ---------------------------------------------------------------------------//

const SECTIONS: Section[] = [
   { title: 'Application Core',   anchor: 'application-core',   schema: appSchema },
   { title: 'Authentication',     anchor: 'authentication',      schema: authSchema },
   { title: 'Database & Cache',   anchor: 'database--cache',     schema: databaseSchema },
   { title: 'Third-Party Services', anchor: 'third-party-services', schema: servicesSchema },
   { title: 'Stellar Network',    anchor: 'stellar-network',     schema: stellarSchema },
   { title: 'On-Chain Contracts', anchor: 'on-chain-contracts',  schema: contractsSchema },
   { title: 'Protocol Economics', anchor: 'protocol-economics',  schema: protocolSchema },
   { title: 'Background Jobs',    anchor: 'background-jobs',     schema: jobsSchema },
];

function buildToc(sections: Section[]): string {
   const items = sections.map(
      s => `- [${s.title}](#${s.anchor})`
   );
   return `## Contents\n\n${items.join('\n')}\n`;
}

function buildDocument(): string {
   const toc = buildToc(SECTIONS);
   const body = SECTIONS.map(renderSection).join('\n---\n\n');
   return (
      `# Environment Variables Reference\n\n` +
      `> **Auto-generated** — do not edit by hand.  ` +
      `Run \`pnpm docs:env\` to regenerate from \`src/config/schemas/\`.\n\n` +
      `${toc}\n---\n\n${body}`
   );
}

// ---------------------------------------------------------------------------//
// Entry point                                                                 //
// ---------------------------------------------------------------------------//

const OUTPUT_PATH = path.resolve(__dirname, '../../docs/ENVIRONMENT_VARIABLES.md');

fs.mkdirSync(path.dirname(OUTPUT_PATH), { recursive: true });
fs.writeFileSync(OUTPUT_PATH, buildDocument(), 'utf-8');
console.log(`Wrote ${OUTPUT_PATH}`);
