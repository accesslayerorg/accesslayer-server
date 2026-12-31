import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import ts from 'typescript';

const configPath = resolve('tsconfig.json');
const { config } = ts.readConfigFile(configPath, ts.sys.readFile);
const { options } = ts.parseJsonConfigFileContent(
   config,
   ts.sys,
   process.cwd()
);
const resolutionCache = ts.createModuleResolutionCache(
   process.cwd(),
   name => name,
   options
);
const files = ts.sys.readDirectory(
   'src',
   ['.ts', '.tsx', '.js', '.jsx'],
   [
      '**/*.test.*',
      '**/*.spec.*',
      '**/*.d.ts',
      '**/__mocks__/**',
      '**/__tests__/**',
   ]
);
const paths = new Map(files.map(file => [resolve(file), file]));
const graph = new Map();
const boundaries = [];
const moduleOf = file => /^src\/modules\/([^/]+)\//.exec(file)?.[1];

for (const file of files) {
   const imports = ts.preProcessFile(
      readFileSync(file, 'utf8'),
      true,
      true
   ).importedFiles;
   const targets = new Set();
   for (const { fileName } of imports) {
      const { resolvedModule } = ts.resolveModuleName(
         fileName,
         resolve(file),
         options,
         ts.sys,
         resolutionCache
      );
      const target =
         resolvedModule && paths.get(resolve(resolvedModule.resolvedFileName));
      if (!target || targets.has(target)) continue;
      targets.add(target);
      if (
         moduleOf(file) &&
         moduleOf(target) &&
         moduleOf(file) !== moduleOf(target) &&
         /\.(routes|controllers)\.[jt]sx?$/.test(target)
      ) {
         boundaries.push(`${file} -> ${target}`);
      }
   }
   graph.set(file, targets);
}

// An edge participates in a cycle exactly when its target can reach its source.
function reaches(start, goal) {
   const seen = new Set();
   const pending = [start];
   while (pending.length) {
      const file = pending.pop();
      if (file === goal) return true;
      if (seen.has(file)) continue;
      seen.add(file);
      pending.push(...graph.get(file));
   }
   return false;
}

const cycles = [];
for (const [source, targets] of graph) {
   for (const target of targets) {
      if (reaches(target, source)) cycles.push(`${source} -> ${target}`);
   }
}

const report = { cycles: cycles.sort(), boundaries: boundaries.sort() };
if (process.argv.includes('--report')) {
   console.log(JSON.stringify(report, null, 3));
} else {
   const baseline = JSON.parse(
      readFileSync(
         new URL('./dependency-baseline.json', import.meta.url),
         'utf8'
      )
   );
   for (const kind of Object.keys(report)) {
      const accepted = new Set(baseline[kind].map(entry => entry.edge));
      for (const edge of report[kind]) {
         if (!accepted.delete(edge)) {
            console.error(
               `New ${kind === 'cycles' ? 'circular import' : 'module boundary violation'}: ${edge}`
            );
            process.exitCode = 1;
         }
      }
      for (const edge of accepted) {
         console.error(`Remove stale ${kind} exception: ${edge}`);
         process.exitCode = 1;
      }
   }
   if (!process.exitCode)
      console.log(
         `Dependency check passed (${cycles.length} existing circular edges, ${boundaries.length} existing boundary exceptions).`
      );
}
