#!/usr/bin/env node
// scripts/generate-changelog.mjs
// Generates Keep a Changelog 1.1.0 release notes from Conventional Commits
// and automatically calls out required Prisma migrations and new env vars (#1455).
//
// Complexity: O(C + M + E) where C = commits in range, M = changed migration files,
// E = lines in .env.example.
//
// Usage:
//   node scripts/generate-changelog.mjs [--from <ref>] [--to <ref>] [--version <semver>] [--output <file>]

import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';

const SECTION_ORDER = [
   'Added',
   'Changed',
   'Deprecated',
   'Removed',
   'Fixed',
   'Security',
];

function parseArgs(argv) {
   const opts = {
      from: undefined,
      to: 'HEAD',
      version: undefined,
      output: undefined,
      date: new Date().toISOString().slice(0, 10),
   };

   for (let i = 0; i < argv.length; i++) {
      const arg = argv[i];
      const next = argv[i + 1];
      if (arg === '--from' && next) {
         opts.from = next;
         i++;
      } else if (arg === '--to' && next) {
         opts.to = next;
         i++;
      } else if (arg === '--version' && next) {
         opts.version = next.replace(/^v/, '');
         i++;
      } else if (arg === '--output' && next) {
         opts.output = next;
         i++;
      } else if (arg === '--date' && next) {
         opts.date = next;
         i++;
      }
   }

   if (!opts.version) {
      const pkg = JSON.parse(
         readFileSync(path.resolve(process.cwd(), 'package.json'), 'utf8')
      );
      opts.version = pkg.version;
   }
   return opts;
}

function git(args) {
   return execFileSync('git', args, { encoding: 'utf8' }).trim();
}

function detectPreviousTag(toRef) {
   try {
      const tag = git(['describe', '--tags', '--abbrev=0', `${toRef}^`]);
      return tag || undefined;
   } catch {
      return undefined;
   }
}

function classifyCommit(subject) {
   const match = subject.match(/^([a-z]+)(\([^)]+\))?(!)?:\s*(.+)$/i);
   if (!match) {
      return { section: 'Changed', text: subject, breaking: false };
   }
   const type = match[1].toLowerCase();
   const scope = match[2] ? `${match[2]} ` : '';
   const breaking = Boolean(match[3]);
   const desc = match[4].trim();

   let section = 'Changed';
   if (type === 'feat') section = 'Added';
   else if (type === 'fix') section = 'Fixed';
   else if (type === 'security' || type === 'sec') section = 'Security';
   else if (type === 'deprecate') section = 'Deprecated';
   else if (type === 'remove') section = 'Removed';
   else if (
      type === 'chore' ||
      type === 'ci' ||
      type === 'docs' ||
      type === 'test' ||
      type === 'style'
   ) {
      section = null;
   }

   return {
      section,
      text: `${breaking ? '**BREAKING**: ' : ''}${scope}${desc}`,
      breaking,
   };
}

function extractEnvKeys(content) {
   const keys = new Set();
   for (const raw of content.split(/\r?\n/)) {
      const line = raw.trim();
      if (!line || line.startsWith('#')) continue;
      const eq = line.indexOf('=');
      if (eq > 0) {
         const key = line.slice(0, eq).trim();
         if (/^[A-Z0-9_]+$/.test(key)) keys.add(key);
      }
   }
   return keys;
}

function getRequiredMigrations(range) {
   try {
      const args = range
         ? ['diff', '--name-only', '--diff-filter=AM', range, '--', 'prisma/schema/migrations']
         : ['ls-files', 'prisma/schema/migrations'];
      return git(args)
         .split('\n')
         .map(s => s.trim())
         .filter(f => f.endsWith('migration.sql'))
         .sort();
   } catch {
      return [];
   }
}

function getNewEnvVars(fromRef, toRef) {
   if (!fromRef) return [];
   try {
      const before = git(['show', `${fromRef}:.env.example`]);
      const after = git(['show', `${toRef}:.env.example`]);
      const prevKeys = extractEnvKeys(before);
      const nextKeys = extractEnvKeys(after);
      return [...nextKeys].filter(k => !prevKeys.has(k)).sort();
   } catch {
      return [];
   }
}

function main() {
   const opts = parseArgs(process.argv.slice(2));
   const fromRef = opts.from ?? detectPreviousTag(opts.to);
   const range = fromRef ? `${fromRef}..${opts.to}` : undefined;

   const logArgs = ['log', '--no-merges', '--pretty=format:%h%x09%s'];
   if (range) logArgs.push(range);
   else logArgs.push('-n', '50');

   const rawLog = git(logArgs);
   const sections = new Map(SECTION_ORDER.map(s => [s, []]));

   for (const line of rawLog.split('\n').filter(Boolean)) {
      const [sha, subject] = line.split('\t');
      if (!subject) continue;
      const { section, text } = classifyCommit(subject);
      if (!section) continue;
      sections.get(section).push(`- ${text} (\`${sha}\`)`);
   }

   const migrations = getRequiredMigrations(range);
   const newEnvVars = getNewEnvVars(fromRef, opts.to);

   const out = [];
   out.push(`## [${opts.version}] - ${opts.date}`);
   out.push('');
   if (fromRef) {
      out.push(`Changes since \`${fromRef}\`.`);
      out.push('');
   }

   let wroteSection = false;
   for (const section of SECTION_ORDER) {
      const items = sections.get(section);
      if (!items || items.length === 0) continue;
      wroteSection = true;
      out.push(`### ${section}`);
      for (const item of items) out.push(item);
      out.push('');
   }
   if (!wroteSection) {
      out.push('### Changed');
      out.push('- Maintenance and internal improvements.');
      out.push('');
   }

   out.push('### Required Migrations');
   if (migrations.length === 0) {
      out.push('- None');
   } else {
      for (const m of migrations) out.push(`- \`${m}\``);
   }
   out.push('');

   out.push('### New Environment Variables');
   if (newEnvVars.length === 0) {
      out.push('- None');
   } else {
      for (const v of newEnvVars) out.push(`- \`${v}\``);
   }
   out.push('');

   out.push('### Rollback');
   out.push(
      fromRef
         ? `- Redeploy previous tag \`${fromRef}\` and verify \`GET /api/v1/health/ready\` and \`GET /api/v1/status\`.`
         : '- Redeploy previous known-good container/artifact and verify `GET /api/v1/health/ready` and `GET /api/v1/status`.'
   );
   out.push(
      '- Keep additive expand/contract migrations in place during app rollback; see `docs/versioning-and-releases.md`.'
   );
   out.push('');

   const markdown = out.join('\n');
   if (opts.output) {
      writeFileSync(path.resolve(process.cwd(), opts.output), markdown, 'utf8');
   } else {
      process.stdout.write(markdown);
   }
}

main();
