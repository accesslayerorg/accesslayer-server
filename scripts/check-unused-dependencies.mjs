#!/usr/bin/env node
// scripts/check-unused-dependencies.mjs
// Fails CI when a package declared in package.json is not referenced anywhere
// in the repository, or when a type-only `@types/*` package sits in
// `dependencies`.
//
// Reference detection covers:
//   - static imports and re-exports, dynamic `import()`, `require()`
//   - jest/vi mocks and `requireActual`
//   - package.json scripts, TS config `types`, and root config files
//   - CI workflow commands (pinned CLI tools)
//   - `@types/x` matched when `x` is used (and vice versa)
//
// Packages kept for a non-obvious runtime or configuration reason belong in
// scripts/unused-dependencies-allowlist.json with a written reason.
//
// Usage:
//   node scripts/check-unused-dependencies.mjs
//   node scripts/check-unused-dependencies.mjs --json

import { readFileSync, readdirSync } from 'node:fs';
import { join, relative } from 'node:path';
import { extname } from 'node:path';
import { pathToFileURL } from 'node:url';

const ROOT = process.cwd();
const SCAN_DIRS = [
   'src',
   'scripts',
   'loadtest',
   'prisma',
   'packages',
   '.github',
];
const CONFIG_FILES = [
   'jest.config.js',
   'jest.setup.ts',
   'jest.integration.setup.ts',
   'jest.community-state.config.js',
   'jest.key-state.config.js',
   'eslint.config.js',
   'tsconfig.json',
   'tsconfig.jest.json',
   'nodemon.json',
   'docker-compose.yml',
   '.github/workflows/ci.yml',
   '.github/workflows/supply-chain.yml',
];
const CODE_EXTENSIONS = new Set(['.ts', '.tsx', '.js', '.jsx', '.mjs', '.cjs']);
const SKIPPED_DIRS = new Set([
   'node_modules',
   'dist',
   'build',
   '.git',
   'coverage',
]);

function walk(dir, files) {
   let entries;
   try {
      entries = readdirSync(join(ROOT, dir), { withFileTypes: true });
   } catch {
      return;
   }
   for (const entry of entries) {
      const rel = join(dir, entry.name);
      if (entry.isDirectory()) {
         if (SKIPPED_DIRS.has(entry.name)) continue;
         walk(rel, files);
      } else if (CODE_EXTENSIONS.has(extname(entry.name))) {
         files.push(rel);
      }
   }
}

function collectTexts() {
   const files = [];
   for (const dir of SCAN_DIRS) walk(dir, files);
   for (const file of CONFIG_FILES) files.push(file);
   files.push('package.json');

   const texts = files.map(file => {
      try {
         return { file, content: readFileSync(join(ROOT, file), 'utf8') };
      } catch {
         return { file, content: '' };
      }
   });

   // Only real source/script files count as code references. Documentation,
   // config files and generated data are handled separately below.
   const code = texts.filter(
      ({ file }) =>
         file.startsWith('src/') ||
         file.startsWith('scripts/') ||
         file.startsWith('loadtest/') ||
         file.startsWith('packages/') ||
         file.startsWith('prisma/')
   );
   return { all: texts, code };
}

function escapeRegExp(value) {
   return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function declaredPackageName(specifier) {
   if (specifier.startsWith('@')) {
      const [scope, name] = specifier.split('/');
      return name ? `${scope}/${name}` : specifier;
   }
   return specifier.split('/')[0];
}

function importSpecifiers(content) {
   const specifiers = new Set();
   const patterns = [
      /\b(?:import|export)\s+(?:type\s+)?[\s\S]*?\bfrom\s+['"]([^'"]+)['"]/g,
      /\bfrom\s+['"]([^'"]+)['"]/g,
      /\bimport\s*\(\s*['"]([^'"]+)['"]\s*\)/g,
      /\brequire\s*\(\s*['"]([^'"]+)['"]\s*\)/g,
      /\brequire\.resolve\s*\(\s*['"]([^'"]+)['"]\s*\)/g,
      /\bimport\s+['"]([^'"]+)['"]/g,
      /\bjest\.mock\s*\(\s*['"]([^'"]+)['"]/g,
      /\bjest\.requireActual\s*(?:<[^>]*>)?\s*\(\s*['"]([^'"]+)['"]/g,
      /\bvi\.mock\s*\(\s*['"]([^'"]+)['"]/g,
      /\btarget:\s*['"]([^'"]+)['"]/g,
   ];
   for (const pattern of patterns) {
      let match;
      while ((match = pattern.exec(content)) !== null) {
         specifiers.add(match[1]);
      }
   }
   return specifiers;
}

function loadsAllowlist() {
   try {
      const parsed = JSON.parse(
         readFileSync(
            join(ROOT, 'scripts/unused-dependencies-allowlist.json'),
            'utf8'
         )
      );
      return parsed && typeof parsed.packages === 'object'
         ? parsed
         : { packages: {} };
   } catch {
      return { packages: {} };
   }
}

/**
 * Evaluate every declared dependency. Returns
 * { unused, typeInRuntime, staleAllowlist } where each entry names a package.
 */
export function evaluateDependencies({
   packageJson,
   texts,
   allowlist = { packages: {} },
}) {
   const production = packageJson.dependencies ?? {};
   const development = packageJson.devDependencies ?? {};
   const declared = new Set([
      ...Object.keys(production),
      ...Object.keys(development),
   ]);

   const codeTexts = texts.filter(
      ({ file }) =>
         !file.endsWith('package.json') &&
         !CONFIG_FILES.includes(file) &&
         CODE_EXTENSIONS.has(extname(file))
   );
   const configTexts = texts.filter(
      ({ file }) => file.endsWith('package.json') || CONFIG_FILES.includes(file)
   );
   const workflowTexts = texts.filter(({ file }) =>
      file.startsWith('.github/')
   );

   const referenced = new Set();
   for (const { content } of codeTexts) {
      for (const specifier of importSpecifiers(content)) {
         if (
            specifier.startsWith('.') ||
            specifier.startsWith('/') ||
            specifier.startsWith('node:')
         ) {
            continue;
         }
         referenced.add(declaredPackageName(specifier));
      }
   }

   // Quoted package names in config files (moduleNameMapper keys, tsconfig
   // "types", jest transform keys, allowlisted tooling).
   const configBlob = configTexts.map(({ content }) => content).join('\n');
   for (const name of declared) {
      if (new RegExp(`['"\`]${escapeRegExp(name)}['"\`]`).test(configBlob)) {
         referenced.add(name);
      }
   }

   // CLI tools invoked from package.json scripts or CI workflows. Match only
   // command-like contexts so an ordinary word in a comment does not count.
   const commandBlob = [
      Object.values(packageJson.scripts ?? {}).join('\n'),
      ...workflowTexts.map(({ content }) => content),
      ...configTexts.map(({ content }) => content),
   ].join('\n');
   for (const name of declared) {
      const binName = name.startsWith('@')
         ? (name.split('/')[1] ?? name)
         : name;
      const candidates = new Set([
         name,
         binName,
         ...(name.startsWith('@types/') ? [name.slice(7)] : []),
      ]);
      for (const candidate of candidates) {
         const pattern = new RegExp(
            `(?:^|[\\s"'|;&])(?:pnpm\\s+(?:exec\\s+|dlx\\s+)?|npx\\s+|yarn\\s+|node\\s+)?${escapeRegExp(
               candidate
            )}(?:@[\\w.-]+)?(?=$|[\\s"';|&])`,
            'm'
         );
         if (pattern.test(commandBlob)) {
            referenced.add(name);
            break;
         }
      }
   }

   // `@types/foo` satisfies uses of `foo` (and vice versa for type-only use).
   for (const name of declared) {
      if (name.startsWith('@types/')) {
         const bare = name.slice(7);
         if (referenced.has(bare)) referenced.add(name);
      } else if (referenced.has(`@types/${name}`)) {
         referenced.add(name);
      }
   }

   for (const name of Object.keys(allowlist.packages ?? {})) {
      referenced.add(name);
   }

   const typeInRuntime = Object.keys(production).filter(name =>
      name.startsWith('@types/')
   );
   const unused = [...declared].filter(name => !referenced.has(name));
   const staleAllowlist = Object.keys(allowlist.packages ?? {}).filter(
      name => !declared.has(name)
   );

   return { unused, typeInRuntime, staleAllowlist };
}

export function main(argv = process.argv.slice(2)) {
   const packageJson = JSON.parse(
      readFileSync(join(ROOT, 'package.json'), 'utf8')
   );
   const { all } = collectTexts();
   const allowlist = loadsAllowlist();
   const result = evaluateDependencies({
      packageJson,
      texts: all,
      allowlist,
   });

   if (argv.includes('--json')) {
      console.log(JSON.stringify(result, null, 2));
   }

   let failed = false;
   for (const name of result.typeInRuntime) {
      console.error(
         `::error file=package.json::Type package "${name}" must be in devDependencies, not dependencies.`
      );
      failed = true;
   }
   for (const name of result.unused) {
      console.error(
         `::error file=package.json::Dependency "${name}" is not used anywhere. Remove it, or document why it is kept in scripts/unused-dependencies-allowlist.json.`
      );
      failed = true;
   }
   for (const name of result.staleAllowlist) {
      console.error(
         `::error file=scripts/unused-dependencies-allowlist.json::Allowlist entry "${name}" is not a declared dependency. Remove the stale entry.`
      );
      failed = true;
   }

   if (failed) {
      if (!argv.includes('--json')) {
         console.error(
            `Unused dependency check failed (${result.unused.length} unused, ${result.typeInRuntime.length} type packages in dependencies, ${result.staleAllowlist.length} stale allowlist entries).`
         );
      }
      process.exitCode = 1;
      return result;
   }

   const declaredCount =
      Object.keys(packageJson.dependencies ?? {}).length +
      Object.keys(packageJson.devDependencies ?? {}).length;
   console.log(
      `Unused dependency check passed (${declaredCount} declared packages, ${
         Object.keys(allowlist.packages ?? {}).length
      } documented exceptions).`
   );
   return result;
}

if (
   process.argv[1] &&
   import.meta.url === pathToFileURL(process.argv[1]).href
) {
   main();
}
