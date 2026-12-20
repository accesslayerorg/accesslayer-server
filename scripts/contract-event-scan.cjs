// scripts/contract-event-scan.cjs
// Text-only scan of the contracts repository for emitted events (#1495).
// Nothing is built or executed: Rust sources are read as text.
'use strict';

const fs = require('fs');
const path = require('path');

const SKIPPED_DIRS = new Set(['target', 'node_modules', '.git', 'tests']);
const NAME_PATTERNS = [
   /symbol_short!\(\s*"([^"]+)"\s*\)/,
   /Symbol::new\(\s*[^,]+,\s*"([^"]+)"\s*\)/,
   /Symbol::short\(\s*"([^"]+)"\s*\)/,
];

function isTestFile(file) {
   const base = path.basename(file);
   return (
      base === 'test.rs' ||
      base === 'tests.rs' ||
      base.endsWith('_test.rs') ||
      base.endsWith('_tests.rs')
   );
}

/** Index just past the bracket closing the one at `start`. */
function balanced(text, start) {
   let depth = 0;
   for (let i = start; i < text.length; i += 1) {
      const ch = text[i];
      if (ch === '"') {
         i += 1;
         while (i < text.length && text[i] !== '"')
            i += text[i] === '\\' ? 2 : 1;
      } else if ('([{'.includes(ch)) {
         depth += 1;
      } else if (')]}'.includes(ch)) {
         depth -= 1;
         if (depth === 0) return i + 1;
      }
   }
   return text.length;
}

function splitTop(text) {
   const parts = [];
   let depth = 0;
   let current = '';
   for (let i = 0; i < text.length; i += 1) {
      const ch = text[i];
      if (ch === '"') {
         let j = i + 1;
         while (j < text.length && text[j] !== '"')
            j += text[j] === '\\' ? 2 : 1;
         current += text.slice(i, j + 1);
         i = j;
         continue;
      }
      if ('([{'.includes(ch)) depth += 1;
      else if (')]}'.includes(ch)) depth -= 1;
      if (ch === ',' && depth === 0) {
         parts.push(current.trim());
         current = '';
      } else {
         current += ch;
      }
   }
   if (current.trim()) parts.push(current.trim());
   return parts;
}

const norm = text => text.replace(/\s+/g, ' ').trim();

function tupleItems(expr) {
   const e = expr.trim();
   if (e.startsWith('(') && balanced(e, 0) === e.length)
      return splitTop(e.slice(1, -1));
   return e ? [e] : [];
}

function eventName(first) {
   for (const pattern of NAME_PATTERNS) {
      const match = pattern.exec(first);
      if (match) return match[1];
   }
   return null;
}

function stripTests(text) {
   const match = /#\[cfg\(test\)\]\s*(?:pub\s+)?mod\s+\w+\s*\{/.exec(text);
   return match ? text.slice(0, match.index) : text;
}

/** Events emitted through `publish(topics, data)` in one source file. */
function scanPublishCalls(contract, text) {
   const events = [];
   const publish = /\.publish\(/g;
   let match;
   while ((match = publish.exec(text))) {
      const start = match.index + match[0].length - 1;
      const end = balanced(text, start);
      const args = splitTop(text.slice(start + 1, end - 1));
      if (args.length !== 2) continue;
      let topicsExpr = args[0];
      if (/^\w+$/.test(topicsExpr)) {
         const before = text.slice(0, match.index);
         const let_ = new RegExp(
            `let\\s+${topicsExpr}\\s*(?::[^=]+)?=\\s*\\(`,
            'g'
         );
         let found = null;
         let m;
         while ((m = let_.exec(before))) found = m;
         if (found) {
            const open = found.index + found[0].length - 1;
            topicsExpr = before.slice(open, balanced(before, open));
         }
      }
      const topics = tupleItems(topicsExpr);
      const name = topics.length ? eventName(topics[0]) : null;
      if (!name) continue;
      events.push({
         contract,
         name,
         topicCount: topics.length,
         dataFields: tupleItems(args[1]).map(norm),
      });
   }
   return events;
}

/** `#[contractevent]` structs: topic fields are marked `#[topic]`. */
function scanEventStructs(contract, text) {
   const events = [];
   const re =
      /#\[contractevent([^\]]*)\]\s*(?:#\[[^\]]*\]\s*)*pub\s+struct\s+(\w+)\s*\{([\s\S]*?)\n\s*\}/g;
   let match;
   while ((match = re.exec(text))) {
      const override = /topics\s*=\s*\[\s*"([^"]+)"/.exec(match[1]);
      const name = override
         ? override[1]
         : match[2].replace(/(?<!^)([A-Z])/g, '_$1').toLowerCase();
      let topics = 1;
      let pendingTopic = false;
      const dataFields = [];
      for (const line of match[3].split('\n')) {
         const trimmed = line.trim();
         if (trimmed.startsWith('#[topic]')) {
            pendingTopic = true;
            continue;
         }
         const field = /^(?:pub\s+)?(\w+)\s*:\s*(.+?),?$/.exec(trimmed);
         if (field && !trimmed.startsWith('//')) {
            if (pendingTopic) topics += 1;
            else dataFields.push(`${field[1]}: ${norm(field[2])}`);
            pendingTopic = false;
         }
      }
      events.push({ contract, name, topicCount: topics, dataFields });
   }
   return events;
}

function walk(dir, out = []) {
   for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      if (entry.isDirectory()) {
         if (!SKIPPED_DIRS.has(entry.name))
            walk(path.join(dir, entry.name), out);
      } else if (entry.name.endsWith('.rs') && !isTestFile(entry.name)) {
         out.push(path.join(dir, entry.name));
      }
   }
   return out;
}

/** Every event emitted under `contractsDir`, sorted and de-duplicated. */
function scanContractEvents(contractsDir) {
   const seen = new Map();
   for (const file of walk(contractsDir).sort()) {
      const relative = path.relative(contractsDir, file).split(path.sep);
      const contract = relative[0] === 'contracts' ? relative[1] : relative[0];
      const text = stripTests(fs.readFileSync(file, 'utf8'));
      for (const event of [
         ...scanPublishCalls(contract, text),
         ...scanEventStructs(contract, text),
      ]) {
         seen.set(
            `${event.contract}/${event.name}/${event.topicCount}/${event.dataFields.join('|')}`,
            event
         );
      }
   }
   return [...seen.values()].sort((a, b) =>
      `${a.contract}/${a.name}`.localeCompare(`${b.contract}/${b.name}`)
   );
}

module.exports = {
   scanContractEvents,
   scanPublishCalls,
   scanEventStructs,
   tupleItems,
};
