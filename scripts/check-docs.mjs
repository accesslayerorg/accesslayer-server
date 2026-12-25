#!/usr/bin/env node
// scripts/check-docs.mjs
// Documentation link and index check.
//
// 1. Every relative link in every Markdown file points to an existing file,
//    and any #anchor points to a heading in the target file.
// 2. docs/README.md lists every Markdown guide under docs/ (except itself).
//
// External http(s) links are not fetched so the check stays deterministic and
// works offline in CI.

import { readFileSync, readdirSync, statSync, existsSync } from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DOCS_DIR = path.join(ROOT, 'docs');
const INDEX_FILE = path.join(DOCS_DIR, 'README.md');
const SKIP_DIRS = new Set([
   '.git',
   'node_modules',
   'dist',
   'coverage',
   'contracts-src',
]);

const errors = [];

function walk(dir, out = []) {
   for (const entry of readdirSync(dir)) {
      if (SKIP_DIRS.has(entry)) continue;
      const full = path.join(dir, entry);
      const stat = statSync(full);
      if (stat.isDirectory()) {
         walk(full, out);
      } else if (entry.endsWith('.md')) {
         out.push(full);
      }
   }
   return out;
}

function slugify(heading) {
   return heading
      .trim()
      .toLowerCase()
      .replace(/<[^>]*>/g, '')
      .replace(/[`*_~]/g, '')
      .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
      .replace(/[^\p{L}\p{N}\s-]/gu, '')
      .replace(/\s+/g, '-');
}

function collectAnchors(file) {
   const anchors = new Set();
   const seen = new Map();
   const lines = readFileSync(file, 'utf8').split('\n');
   let inFence = false;
   for (const line of lines) {
      if (/^\s*```/.test(line)) {
         inFence = !inFence;
         continue;
      }
      if (inFence) continue;
      const match = /^(#{1,6})\s+(.*?)\s*#*\s*$/.exec(line);
      if (!match) continue;
      const base = slugify(match[2]);
      const count = seen.get(base) ?? 0;
      seen.set(base, count + 1);
      anchors.add(count === 0 ? base : `${base}-${count}`);
   }
   return anchors;
}

function stripCode(markdown) {
   // Remove fenced code blocks, then inline code spans, keeping newlines.
   const withoutFences = markdown.replace(
      /^(\s*)(```|~~~)[^\n]*\n[\s\S]*?^\s*\2[^\n]*$/gm,
      match => match.replace(/[^\n]/g, ' ')
   );
   return withoutFences.replace(/`[^`\n]*`/g, match =>
      ' '.repeat(match.length)
   );
}

function extractLinks(markdown) {
   const cleaned = stripCode(markdown);
   const links = [];
   const pattern =
      /!?\[[^\]]*\]\(\s*(<[^>]+>|[^)\s]+)(?:\s+["'][^"']*["'])?\s*\)/g;
   let match;
   while ((match = pattern.exec(cleaned)) !== null) {
      links.push(match[1].replace(/^<|>$/g, ''));
   }
   return links;
}

const markdownFiles = walk(ROOT);
const anchorCache = new Map();
function anchorsFor(file) {
   if (!anchorCache.has(file)) anchorCache.set(file, collectAnchors(file));
   return anchorCache.get(file);
}

for (const file of markdownFiles) {
   const relFile = path.relative(ROOT, file);
   const content = readFileSync(file, 'utf8');
   for (const rawTarget of extractLinks(content)) {
      if (/^(https?:|mailto:|tel:|data:)/i.test(rawTarget)) continue;

      const hashIndex = rawTarget.indexOf('#');
      const rawPath =
         hashIndex === -1 ? rawTarget : rawTarget.slice(0, hashIndex);
      const rawAnchor = hashIndex === -1 ? '' : rawTarget.slice(hashIndex + 1);

      let targetFile;
      if (rawPath === '') {
         targetFile = file;
      } else {
         let decodedPath = rawPath;
         try {
            decodedPath = decodeURIComponent(rawPath);
         } catch {
            // Keep the raw path when it is not valid percent-encoding.
         }
         targetFile = path.resolve(path.dirname(file), decodedPath);
      }

      if (!existsSync(targetFile)) {
         errors.push(`${relFile}: broken link "${rawTarget}"`);
         continue;
      }

      if (rawAnchor && targetFile.endsWith('.md')) {
         let anchor = rawAnchor;
         try {
            anchor = decodeURIComponent(rawAnchor);
         } catch {
            // Keep raw anchor.
         }
         if (!anchorsFor(targetFile).has(anchor.toLowerCase())) {
            errors.push(
               `${relFile}: broken anchor "${rawTarget}" (no heading #${anchor} in ${path.relative(ROOT, targetFile)})`
            );
         }
      }
   }
}

// Index completeness: every guide under docs/ must be linked from docs/README.md.
const indexLinks = new Set();
if (!existsSync(INDEX_FILE)) {
   errors.push('docs/README.md: documentation index is missing');
} else {
   const indexContent = readFileSync(INDEX_FILE, 'utf8');
   for (const rawTarget of extractLinks(indexContent)) {
      if (/^(https?:|mailto:|tel:|data:)/i.test(rawTarget)) continue;
      const rawPath = rawTarget.split('#')[0];
      if (!rawPath) continue;
      let decoded = rawPath;
      try {
         decoded = decodeURIComponent(rawPath);
      } catch {
         // Keep raw path.
      }
      const target = path.resolve(path.dirname(INDEX_FILE), decoded);
      indexLinks.add(path.normalize(target));
   }

   for (const file of markdownFiles) {
      const normalized = path.normalize(file);
      if (!normalized.startsWith(DOCS_DIR + path.sep)) continue;
      if (normalized === path.normalize(INDEX_FILE)) continue;
      if (!indexLinks.has(normalized)) {
         errors.push(
            `docs/README.md: documentation index does not list "${path.relative(ROOT, file)}"`
         );
      }
   }
}

if (errors.length > 0) {
   for (const error of errors) {
      console.error(`::error::${error}`);
   }
   console.error(`Documentation check failed with ${errors.length} error(s).`);
   process.exit(1);
}

console.log(
   `Documentation check passed: ${markdownFiles.length} Markdown file(s), no broken links, index lists every docs guide.`
);
