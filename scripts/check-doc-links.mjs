#!/usr/bin/env node
// Checks markdown links and anchors across the repository, and confirms that
// docs/README.md links to every guide under docs/. Run with:
//
//   pnpm check:docs
//
// Fenced code blocks and inline code are ignored so example paths do not
// produce false positives. External links (http, https, mailto) are skipped.

import { readdirSync, readFileSync, statSync, existsSync } from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DOCS_DIR = path.join(ROOT, 'docs');
const DOCS_INDEX = path.join(DOCS_DIR, 'README.md');
const SKIP_DIRS = new Set([
   '.git',
   'node_modules',
   'dist',
   'coverage',
   '.husky',
   'contracts-src',
]);

function walk(dir, out = []) {
   for (const entry of readdirSync(dir, { withFileTypes: true })) {
      if (SKIP_DIRS.has(entry.name)) continue;
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) {
         walk(full, out);
      } else if (entry.isFile() && entry.name.toLowerCase().endsWith('.md')) {
         out.push(full);
      }
   }
   return out;
}

function rel(file) {
   return path.relative(ROOT, file).split(path.sep).join('/');
}

function stripCode(markdown) {
   // Remove fenced code blocks, keeping line count stable.
   const withoutFences = markdown.replace(/```[\s\S]*?```/g, match =>
      match.replace(/[^\n]/g, ' ')
   );
   // Remove inline code spans.
   return withoutFences.replace(/`[^`\n]*`/g, ' ');
}

function githubSlug(heading) {
   return heading
      .trim()
      .toLowerCase()
      .replace(/<[^>]*>/g, '')
      .replace(/[^\p{L}\p{N}\s_-]/gu, '')
      .trim()
      .replace(/\s/g, '-');
}

function collectAnchors(markdown) {
   const anchors = new Set();
   const text = stripCode(markdown);
   const lines = text.split('\n');
   let inComment = false;
   for (const line of lines) {
      if (inComment) {
         if (line.includes('-->')) inComment = false;
         continue;
      }
      if (line.trimStart().startsWith('<!--')) {
         if (!line.includes('-->')) inComment = true;
         continue;
      }
      const atx = /^\s{0,3}#{1,6}\s+(.*?)\s*#*\s*$/.exec(line);
      if (atx) anchors.add(githubSlug(atx[1]));
      // Explicit HTML anchors: <a name="x"> or <a id="x">.
      for (const match of line.matchAll(
         /\b(?:name|id)\s*=\s*["']([^"']+)["']/gi
      )) {
         anchors.add(match[1].toLowerCase());
      }
   }
   return anchors;
}

function resolveTarget(fromFile, rawTarget) {
   let target = rawTarget.split(/\s+/)[0];
   if (!target) return null;
   if (target.startsWith('<') && target.endsWith('>')) {
      target = target.slice(1, -1);
   }
   if (/^(?:[a-z][a-z0-9+.-]*:|\/\/)/i.test(target)) return null;

   const hashIndex = target.indexOf('#');
   const rawPath = hashIndex === -1 ? target : target.slice(0, hashIndex);
   const rawHash = hashIndex === -1 ? '' : target.slice(hashIndex + 1);

   const decodedPath = decodeURIComponent(rawPath);
   const resolved = decodedPath
      ? path.resolve(path.dirname(fromFile), decodedPath)
      : fromFile;

   return {
      resolved,
      hash: decodeURIComponent(rawHash),
      target,
   };
}

const errors = [];
const markdownFiles = walk(ROOT);
const anchorCache = new Map();

function anchorsFor(file) {
   if (!anchorCache.has(file)) {
      anchorCache.set(file, collectAnchors(readFileSync(file, 'utf8')));
   }
   return anchorCache.get(file);
}

for (const file of markdownFiles) {
   const source = readFileSync(file, 'utf8');
   const text = stripCode(source);
   const linkPattern = /!?\[[^\]]*\]\(([^)\n]+)\)/g;
   for (const match of text.matchAll(linkPattern)) {
      const rawTarget = match[1].trim();
      if (!rawTarget || rawTarget.startsWith('#')) {
         if (rawTarget.startsWith('#')) {
            const hash = decodeURIComponent(rawTarget.slice(1));
            if (hash && !anchorsFor(file).has(hash.toLowerCase())) {
               errors.push(`${rel(file)}: missing anchor "${rawTarget}"`);
            }
         }
         continue;
      }
      const resolved = resolveTarget(file, rawTarget);
      if (!resolved) continue;

      if (!existsSync(resolved.resolved)) {
         errors.push(
            `${rel(file)}: broken link "${rawTarget}" (missing ${rel(
               resolved.resolved
            )})`
         );
         continue;
      }
      if (
         resolved.hash &&
         resolved.resolved.toLowerCase().endsWith('.md') &&
         statSync(resolved.resolved).isFile()
      ) {
         if (!anchorsFor(resolved.resolved).has(resolved.hash.toLowerCase())) {
            errors.push(
               `${rel(file)}: broken anchor "${rawTarget}" in ${rel(
                  resolved.resolved
               )}`
            );
         }
      }
   }
}

// The documentation index must list every guide under docs/.
if (!existsSync(DOCS_INDEX)) {
   errors.push('docs/README.md: documentation index is missing');
} else {
   const indexText = stripCode(readFileSync(DOCS_INDEX, 'utf8'));
   const linked = new Set();
   for (const match of indexText.matchAll(/\[[^\]]*\]\(([^)\n]+)\)/g)) {
      const resolved = resolveTarget(DOCS_INDEX, match[1].trim());
      if (!resolved) continue;
      if (
         existsSync(resolved.resolved) &&
         statSync(resolved.resolved).isFile()
      ) {
         linked.add(path.resolve(resolved.resolved));
      }
   }

   const docsGuides = walk(DOCS_DIR)
      .filter(file => path.resolve(file) !== path.resolve(DOCS_INDEX))
      .sort();
   for (const guide of docsGuides) {
      if (!linked.has(path.resolve(guide))) {
         errors.push(`docs/README.md: index does not list ${rel(guide)}`);
      }
   }
}

if (errors.length > 0) {
   console.error(
      `Documentation link check failed (${errors.length} issue(s)):`
   );
   for (const error of errors) console.error(`  - ${error}`);
   process.exit(1);
}

console.log(
   `Documentation link check passed (${markdownFiles.length} markdown files).`
);
