#!/usr/bin/env node
// scripts/check-unbounded-queries.mjs
// CI guard that detects Prisma `findMany(...)` calls missing a `take` bound (#1423).
//
// Matches the repo's baseline-ratchet pattern (like check-dependencies.mjs and
// build-error-catalog.ts):
// - Existing historical exceptions are tracked in scripts/unbounded-queries-baseline.json.
// - Inline intentional exceptions can be annotated with:
//     // pagination-exempt: <reason>
// - Any NEW unbounded `findMany` call fails CI (exit code 1).
//
// Complexity: O(F * S) where F = source files, S = file length.
//
// Usage:
//   node scripts/check-unbounded-queries.mjs
//   node scripts/check-unbounded-queries.mjs --update-baseline

import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';

const BASELINE_PATH = path.resolve(
   process.cwd(),
   'scripts/unbounded-queries-baseline.json'
);

function listSourceFiles() {
   const output = execFileSync('git', ['ls-files', 'src/'], {
      encoding: 'utf8',
   });
   return output
      .split('\n')
      .map(f => f.trim())
      .filter(
         f =>
            f.endsWith('.ts') &&
            !f.endsWith('.test.ts') &&
            !f.endsWith('.spec.ts') &&
            !f.includes('__tests__') &&
            !f.includes('__mocks__') &&
            !f.includes('/test/')
      );
}

function findUnboundedCalls(filePath) {
   const source = readFileSync(path.resolve(process.cwd(), filePath), 'utf8');
   const lines = source.split(/\r?\n/);
   const findings = [];
   const re = /\.findMany\s*\(/g;
   let match;

   while ((match = re.exec(source)) !== null) {
      const lineIndex = source.slice(0, match.index).split('\n').length - 1;
      const lineNumber = lineIndex + 1;

      // Allow explicit documented exemptions on the same or preceding 2 lines.
      const contextLines = lines
         .slice(Math.max(0, lineIndex - 2), lineIndex + 1)
         .join('\n');
      if (/pagination-exempt:\s*\S+/.test(contextLines)) {
         continue;
      }

      // Extract balanced call expression arguments.
      let depth = 0;
      let i = match.index + match[0].length - 1;
      let end = source.length;
      for (; i < source.length; i++) {
         const ch = source[i];
         if (ch === '(') depth++;
         else if (ch === ')') {
            depth--;
            if (depth === 0) {
               end = i + 1;
               break;
            }
         }
      }

      const call = source.slice(match.index, end);
      const hasTake = /\btake\s*[:,]/.test(call);
      const usesPaginateHelper = /\bpaginateQuery\b/.test(
         source.slice(Math.max(0, match.index - 200), match.index)
      );

      if (!hasTake && !usesPaginateHelper) {
         findings.push({
            file: filePath,
            line: lineNumber,
         });
      }
   }

   return findings;
}

function main() {
   const updateBaseline = process.argv.includes('--update-baseline');
   const files = listSourceFiles();
   const findingsByFile = {};
   let totalUnbounded = 0;

   for (const file of files) {
      const findings = findUnboundedCalls(file);
      if (findings.length > 0) {
         findingsByFile[file] = findings.length;
         totalUnbounded += findings.length;
      }
   }

   if (updateBaseline) {
      const sorted = Object.fromEntries(
         Object.entries(findingsByFile).sort(([a], [b]) => a.localeCompare(b))
      );
      writeFileSync(
         BASELINE_PATH,
         JSON.stringify(
            {
               description:
                  'Baseline counts of historical unbounded Prisma findMany() calls (#1423). New unbounded calls fail CI; burn down entries over time.',
               files: sorted,
            },
            null,
            2
         ) + '\n',
         'utf8'
      );
      console.log(
         `Updated unbounded query baseline: ${totalUnbounded} call(s) across ${Object.keys(sorted).length} file(s).`
      );
      return;
   }

   if (!existsSync(BASELINE_PATH)) {
      console.error(
         `Baseline file missing: ${BASELINE_PATH}. Run with --update-baseline to initialize.`
      );
      process.exit(1);
   }

   const baseline = JSON.parse(readFileSync(BASELINE_PATH, 'utf8'));
   const allowed = baseline.files || {};
   const regressions = [];

   for (const [file, count] of Object.entries(findingsByFile)) {
      const maxAllowed = allowed[file] ?? 0;
      if (count > maxAllowed) {
         regressions.push({ file, count, maxAllowed });
      }
   }

   if (regressions.length > 0) {
      console.error(
         'Unbounded findMany() regression(s) detected (#1423). Add a bounded `take` (e.g. MAX_PAGE_SIZE / DEFAULT_JOB_BATCH_SIZE) or document `// pagination-exempt: <reason>`.'
      );
      for (const r of regressions) {
         console.error(
            `::error file=${r.file}::${r.count} unbounded findMany() call(s), baseline allows ${r.maxAllowed}`
         );
      }
      process.exit(1);
   }

   console.log(
      `Pagination guard passed: no new unbounded findMany() calls (${totalUnbounded} baseline-tracked across ${Object.keys(findingsByFile).length} file(s)).`
   );
}

main();
