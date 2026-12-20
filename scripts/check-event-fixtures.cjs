// scripts/check-event-fixtures.cjs
// Keeps the server's view of contract events in step with the contracts repo (#1495).
//
// Usage:
//   node scripts/check-event-fixtures.cjs --contracts-dir <path> --write   # refresh the fixture
//   node scripts/check-event-fixtures.cjs --contracts-dir <path> --check   # CI
//
// The fixture (src/__fixtures__/contract-events.json) records every event of the
// pinned contracts revision (contracts-revision.txt): contract, name, topic
// count and data fields. --check fails when the contracts changed (a topic or
// field changed, or an event was added or removed) and when an event is neither
// referenced by the server sources nor listed in scripts/ignored-contract-events.json.
'use strict';

const fs = require('fs');
const path = require('path');
const { scanContractEvents } = require('./contract-event-scan.cjs');

const ROOT = path.resolve(__dirname, '..');
const FIXTURE = path.join(ROOT, 'src', '__fixtures__', 'contract-events.json');
const REVISION = path.join(ROOT, 'contracts-revision.txt');
const IGNORED = path.join(__dirname, 'ignored-contract-events.json');
const JSON_INDENT = 3;

function argValue(flag) {
   const index = process.argv.indexOf(flag);
   return index >= 0 ? process.argv[index + 1] : undefined;
}

function serverSources() {
   const out = [];
   const walk = dir => {
      for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
         const full = path.join(dir, entry.name);
         if (entry.isDirectory()) {
            if (entry.name !== '__fixtures__') walk(full);
         } else if (
            entry.name.endsWith('.ts') &&
            !/\.(test|spec)\.ts$/.test(entry.name)
         ) {
            out.push(fs.readFileSync(full, 'utf8'));
         }
      }
   };
   walk(path.join(ROOT, 'src'));
   return out.join('\n');
}

function main() {
   const contractsDir = argValue('--contracts-dir');
   if (!contractsDir) {
      console.error('--contracts-dir is required');
      process.exit(2);
   }
   const revision = fs.readFileSync(REVISION, 'utf8').trim();
   const events = scanContractEvents(path.resolve(contractsDir));
   const fixture =
      JSON.stringify({ revision, events }, null, JSON_INDENT) + '\n';

   if (process.argv.includes('--write')) {
      fs.writeFileSync(FIXTURE, fixture);
      console.log(
         `Wrote ${path.relative(ROOT, FIXTURE)} (${events.length} events)`
      );
      return;
   }

   const problems = [];
   const committed = fs.existsSync(FIXTURE)
      ? fs.readFileSync(FIXTURE, 'utf8')
      : '';
   if (committed !== fixture) {
      const before = new Map(
         (committed ? JSON.parse(committed).events : []).map(e => [
            `${e.contract}/${e.name}`,
            JSON.stringify(e),
         ])
      );
      for (const event of events) {
         const key = `${event.contract}/${event.name}`;
         if (!before.has(key)) problems.push(`new event ${key}`);
         else if (before.get(key) !== JSON.stringify(event))
            problems.push(`changed event ${key}`);
         before.delete(key);
      }
      for (const key of before.keys()) problems.push(`removed event ${key}`);
      problems.push(
         'Fixture is stale. Run: node scripts/check-event-fixtures.cjs --contracts-dir <contracts> --write'
      );
   }

   const ignored = new Set(
      JSON.parse(fs.readFileSync(IGNORED, 'utf8')).map(e => e.name)
   );
   const sources = serverSources();
   for (const name of new Set(events.map(e => e.name))) {
      if (!ignored.has(name) && !sources.includes(name)) {
         problems.push(
            `event "${name}" is not handled by the server and not in scripts/ignored-contract-events.json`
         );
      }
   }

   if (problems.length) {
      console.error(problems.join('\n'));
      process.exit(1);
   }
   console.log(
      `Contract events match the fixture (${events.length} events, revision ${revision})`
   );
}

if (require.main === module) main();
