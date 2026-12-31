// scripts/report-unused-exports.ts
// Reports exports in the TypeScript build that are never used by another
// file and are not referenced inside their defining file.
//
// Usage:
//   pnpm report:unused-exports
//   pnpm exec ts-node --transpile-only scripts/report-unused-exports.ts --json

import { readdirSync } from 'fs';
import path from 'path';
import ts from 'typescript';

const REPO_ROOT = path.resolve(__dirname, '..');
const SRC_ROOT = path.join(REPO_ROOT, 'src');
const SKIPPED_DIRS = new Set([
   'node_modules',
   'lib/templates',
   'lib/upload-scanning',
]);

type ExportKind =
   | 'class'
   | 'enum'
   | 'function'
   | 'interface'
   | 're-export'
   | 'type'
   | 'variable';

interface ExportInfo {
   name: string;
   kind: ExportKind;
   file: string;
   line: number;
   column: number;
}

interface FileInfo {
   path: string;
   sourceFile: ts.SourceFile;
   exports: Map<string, ExportInfo>;
   starReExports: string[];
   identifiers: Set<string>;
}

interface UnusedExport extends ExportInfo {
   file: string;
   line: number;
   column: number;
}

function normalizePath(filePath: string): string {
   return path.resolve(filePath).replace(/\\/g, '/');
}

function relativePath(filePath: string): string {
   return path.relative(REPO_ROOT, filePath).replace(/\\/g, '/');
}

function collectTsFiles(dir: string, files: string[] = []): string[] {
   for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const fullPath = path.join(dir, entry.name);
      const relativeDir = path.relative(SRC_ROOT, fullPath).replace(/\\/g, '/');

      if (entry.isDirectory()) {
         if (!SKIPPED_DIRS.has(relativeDir)) {
            collectTsFiles(fullPath, files);
         }
      } else if (
         entry.isFile() &&
         /\.(ts|tsx)$/.test(entry.name) &&
         !/\.(test|spec)\.(ts|tsx)$/.test(entry.name)
      ) {
         files.push(normalizePath(fullPath));
      }
   }
   return files;
}

function collectAllSourceFiles(dir: string, files: string[] = []): string[] {
   for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const fullPath = path.join(dir, entry.name);
      const relativeDir = path.relative(SRC_ROOT, fullPath).replace(/\\/g, '/');

      if (entry.isDirectory()) {
         if (!SKIPPED_DIRS.has(relativeDir)) {
            collectAllSourceFiles(fullPath, files);
         }
      } else if (entry.isFile() && /\.(ts|tsx)$/.test(entry.name)) {
         files.push(normalizePath(fullPath));
      }
   }
   return files;
}

function loadCompilerOptions(): ts.CompilerOptions {
   const configPath = path.join(REPO_ROOT, 'tsconfig.json');
   const configFile = ts.readConfigFile(configPath, ts.sys.readFile);
   if (configFile.error) {
      throw new Error(
         ts.flattenDiagnosticMessageText(configFile.error.messageText, '\n')
      );
   }
   const parsed = ts.parseJsonConfigFileContent(
      configFile.config,
      ts.sys,
      REPO_ROOT,
      undefined,
      configPath
   );
   return parsed.options;
}

function bindingNames(name: ts.BindingName, names: string[] = []): string[] {
   if (ts.isIdentifier(name)) {
      names.push(name.text);
   } else {
      for (const element of name.elements) {
         if (!ts.isOmittedExpression(element)) {
            bindingNames(element.name, names);
         }
      }
   }
   return names;
}

function hasExportModifier(node: ts.Node): boolean {
   return (
      ts.canHaveModifiers(node) &&
      (ts.getModifiers(node) ?? []).some(
         modifier => modifier.kind === ts.SyntaxKind.ExportKeyword
      ) &&
      !(ts.getModifiers(node) ?? []).some(
         modifier => modifier.kind === ts.SyntaxKind.DefaultKeyword
      )
   );
}

function recordExport(
   exports: Map<string, ExportInfo>,
   name: ts.Node | undefined,
   fallbackText: string,
   kind: ExportKind,
   file: string,
   sourceFile: ts.SourceFile
): void {
   const position = name
      ? sourceFile.getLineAndCharacterOfPosition(name.getStart(sourceFile))
      : { line: 0, character: 0 };
   const exportName = name && ts.isIdentifier(name) ? name.text : fallbackText;

   exports.set(exportName, {
      name: exportName,
      kind,
      file: relativePath(file),
      line: position.line + 1,
      column: position.character + 1,
   });
}

function collectExports(file: string, sourceFile: ts.SourceFile): FileInfo {
   const exports = new Map<string, ExportInfo>();
   const starReExports: string[] = [];

   for (const statement of sourceFile.statements) {
      if (ts.isVariableStatement(statement) && hasExportModifier(statement)) {
         for (const declaration of statement.declarationList.declarations) {
            for (const name of bindingNames(declaration.name)) {
               recordExport(
                  exports,
                  declaration.name,
                  name,
                  'variable',
                  file,
                  sourceFile
               );
            }
         }
      } else if (
         (ts.isFunctionDeclaration(statement) ||
            ts.isClassDeclaration(statement) ||
            ts.isInterfaceDeclaration(statement) ||
            ts.isTypeAliasDeclaration(statement) ||
            ts.isEnumDeclaration(statement)) &&
         hasExportModifier(statement)
      ) {
         const kind: ExportKind = ts.isFunctionDeclaration(statement)
            ? 'function'
            : ts.isClassDeclaration(statement)
              ? 'class'
              : ts.isInterfaceDeclaration(statement)
                ? 'interface'
                : ts.isTypeAliasDeclaration(statement)
                  ? 'type'
                  : 'enum';
         recordExport(
            exports,
            statement.name,
            '<anonymous>',
            kind,
            file,
            sourceFile
         );
      } else if (ts.isExportDeclaration(statement)) {
         if (
            statement.exportClause &&
            ts.isNamedExports(statement.exportClause)
         ) {
            for (const element of statement.exportClause.elements) {
               recordExport(
                  exports,
                  element.name,
                  element.name.text,
                  're-export',
                  file,
                  sourceFile
               );
            }
         } else if (
            statement.exportClause &&
            ts.isNamespaceExport(statement.exportClause)
         ) {
            recordExport(
               exports,
               statement.exportClause.name,
               statement.exportClause.name.text,
               're-export',
               file,
               sourceFile
            );
         } else if (statement.moduleSpecifier) {
            const resolved = resolveModule(statement.moduleSpecifier, file);
            if (resolved) {
               starReExports.push(resolved);
            }
         }
      }
   }

   return {
      path: file,
      sourceFile,
      exports,
      starReExports,
      identifiers: collectIdentifiers(sourceFile),
   };
}

function collectIdentifiers(sourceFile: ts.SourceFile): Set<string> {
   const identifiers = new Set<string>();

   function visit(node: ts.Node): void {
      if (ts.isIdentifier(node)) {
         if (!isNonReferenceIdentifier(node)) {
            identifiers.add(node.text);
         }
         return;
      }
      ts.forEachChild(node, visit);
   }

   visit(sourceFile);
   return identifiers;
}

function isNonReferenceIdentifier(node: ts.Identifier): boolean {
   const parent = node.parent;
   if (!parent) {
      return false;
   }

   if (
      ts.isImportClause(parent) ||
      ts.isImportSpecifier(parent) ||
      ts.isNamespaceImport(parent) ||
      ts.isExportSpecifier(parent) ||
      ts.isNamespaceExport(parent)
   ) {
      return true;
   }

   if (
      (ts.isFunctionDeclaration(parent) ||
         ts.isClassDeclaration(parent) ||
         ts.isInterfaceDeclaration(parent) ||
         ts.isTypeAliasDeclaration(parent) ||
         ts.isEnumDeclaration(parent) ||
         ts.isVariableDeclaration(parent) ||
         ts.isBindingElement(parent) ||
         ts.isParameter(parent) ||
         ts.isPropertyDeclaration(parent) ||
         ts.isPropertySignature(parent) ||
         ts.isMethodDeclaration(parent) ||
         ts.isMethodSignature(parent) ||
         ts.isEnumMember(parent)) &&
      parent.name === node
   ) {
      return true;
   }

   if (
      (ts.isPropertyAccessExpression(parent) || ts.isQualifiedName(parent)) &&
      parent.name === node
   ) {
      return true;
   }

   if (
      (ts.isPropertyAssignment(parent) ||
         ts.isShorthandPropertyAssignment(parent)) &&
      parent.name === node
   ) {
      return true;
   }

   return false;
}

function createModuleResolver(
   compilerOptions: ts.CompilerOptions
): (moduleSpecifier: ts.Expression, containingFile: string) => string | null {
   return (moduleSpecifier, containingFile) => {
      if (!ts.isStringLiteral(moduleSpecifier)) {
         return null;
      }
      const resolved = ts.resolveModuleName(
         moduleSpecifier.text,
         containingFile,
         compilerOptions,
         ts.sys
      ).resolvedModule;
      if (!resolved) {
         return null;
      }
      const resolvedPath = normalizePath(resolved.resolvedFileName);
      if (resolvedPath.endsWith('.d.ts')) {
         return null;
      }
      return resolvedPath;
   };
}

let resolveModule: (
   moduleSpecifier: ts.Expression,
   containingFile: string
) => string | null = () => null;

function targetModule(
   moduleSpecifier: ts.Expression,
   containingFile: string,
   files: Map<string, FileInfo>
): FileInfo | null {
   const resolved = resolveModule(moduleSpecifier, containingFile);
   if (!resolved) {
      return null;
   }
   return files.get(resolved) ?? null;
}

function markAllExportsUsed(
   target: FileInfo,
   used: Map<string, Set<string>>,
   visited = new Set<string>()
): void {
   if (visited.has(target.path)) {
      return;
   }
   visited.add(target.path);

   const usedNames = getUsedNames(used, target.path);
   for (const name of target.exports.keys()) {
      usedNames.add(name);
   }
   for (const starTargetPath of target.starReExports) {
      const starTarget = filesByPath.get(starTargetPath);
      if (starTarget) {
         markAllExportsUsed(starTarget, used, visited);
      }
   }
}

let filesByPath = new Map<string, FileInfo>();

function markExportUsed(
   target: FileInfo,
   exportName: string,
   used: Map<string, Set<string>>,
   visited = new Set<string>()
): void {
   const visitKey = `${target.path}#${exportName}`;
   if (visited.has(visitKey)) {
      return;
   }
   visited.add(visitKey);

   if (target.exports.has(exportName)) {
      getUsedNames(used, target.path).add(exportName);
      return;
   }

   for (const starTargetPath of target.starReExports) {
      const starTarget = filesByPath.get(starTargetPath);
      if (starTarget) {
         markExportUsed(starTarget, exportName, used, visited);
      }
   }
}

function getUsedNames(
   used: Map<string, Set<string>>,
   filePath: string
): Set<string> {
   let names = used.get(filePath);
   if (!names) {
      names = new Set<string>();
      used.set(filePath, names);
   }
   return names;
}

function markModuleImportUsed(
   moduleSpecifier: ts.Expression,
   containingFile: string,
   files: Map<string, FileInfo>,
   used: Map<string, Set<string>>,
   importedName: string | '*'
): void {
   const target = targetModule(moduleSpecifier, containingFile, files);
   if (!target) {
      return;
   }
   if (importedName === '*') {
      markAllExportsUsed(target, used);
   } else {
      markExportUsed(target, importedName, used);
   }
}

function markImportsAndReExportsUsed(
   files: Map<string, FileInfo>,
   used: Map<string, Set<string>>
): void {
   for (const fileInfo of files.values()) {
      const { sourceFile, path: filePath } = fileInfo;

      for (const statement of sourceFile.statements) {
         if (ts.isImportDeclaration(statement)) {
            const clause = statement.importClause;
            if (!clause) {
               continue;
            }
            if (clause.name) {
               markModuleImportUsed(
                  statement.moduleSpecifier,
                  filePath,
                  files,
                  used,
                  'default'
               );
            }
            if (clause.namedBindings) {
               if (ts.isNamespaceImport(clause.namedBindings)) {
                  markModuleImportUsed(
                     statement.moduleSpecifier,
                     filePath,
                     files,
                     used,
                     '*'
                  );
               } else {
                  for (const element of clause.namedBindings.elements) {
                     const importedName = (element.propertyName ?? element.name)
                        .text;
                     markModuleImportUsed(
                        statement.moduleSpecifier,
                        filePath,
                        files,
                        used,
                        importedName
                     );
                  }
               }
            }
         } else if (
            ts.isExportDeclaration(statement) &&
            statement.moduleSpecifier
         ) {
            if (
               statement.exportClause &&
               ts.isNamedExports(statement.exportClause)
            ) {
               for (const element of statement.exportClause.elements) {
                  const importedName = (element.propertyName ?? element.name)
                     .text;
                  markModuleImportUsed(
                     statement.moduleSpecifier,
                     filePath,
                     files,
                     used,
                     importedName
                  );
               }
            } else if (
               statement.exportClause &&
               ts.isNamespaceExport(statement.exportClause)
            ) {
               markModuleImportUsed(
                  statement.moduleSpecifier,
                  filePath,
                  files,
                  used,
                  '*'
               );
            }
         }
      }

      for (const name of fileInfo.identifiers) {
         if (fileInfo.exports.has(name)) {
            getUsedNames(used, filePath).add(name);
         }
      }
   }
}

function compileAndCollect(
   allSourcePaths: string[],
   compilerOptions: ts.CompilerOptions
): Map<string, FileInfo> {
   const program = ts.createProgram(allSourcePaths, {
      ...compilerOptions,
      noEmit: true,
      skipLibCheck: true,
   });
   const files = new Map<string, FileInfo>();

   for (const filePath of allSourcePaths) {
      const sourceFile = program.getSourceFile(filePath);
      if (!sourceFile) {
         continue;
      }
      files.set(filePath, collectExports(filePath, sourceFile));
   }

   return files;
}

function main(): void {
   const args = process.argv.slice(2);
   const json = args.includes('--json');
   const compilerOptions = loadCompilerOptions();
   resolveModule = createModuleResolver(compilerOptions);

   // Exports are checked in the build set. Test files are parsed too so that
   // exports used only by tests are not reported as unused.
   const reportFiles = new Set(collectTsFiles(SRC_ROOT));
   const allSourcePaths = collectAllSourceFiles(SRC_ROOT);
   const files = compileAndCollect(allSourcePaths, compilerOptions);
   filesByPath = files;

   const used = new Map<string, Set<string>>();
   markImportsAndReExportsUsed(files, used);

   const unused: UnusedExport[] = [];
   for (const [filePath, fileInfo] of files) {
      if (!reportFiles.has(filePath)) {
         continue;
      }
      const usedNames = used.get(filePath) ?? new Set<string>();
      for (const exportInfo of fileInfo.exports.values()) {
         if (!usedNames.has(exportInfo.name)) {
            unused.push(exportInfo);
         }
      }
   }

   unused.sort(
      (a, b) =>
         a.file.localeCompare(b.file) ||
         a.line - b.line ||
         a.column - b.column ||
         a.name.localeCompare(b.name)
   );

   if (json) {
      console.log(
         JSON.stringify(
            {
               total: unused.length,
               files: new Set(unused.map(item => item.file)).size,
               exports: unused,
            },
            null,
            3
         )
      );
      return;
   }

   if (unused.length === 0) {
      console.log('No unused exports found.');
      return;
   }

   for (const item of unused) {
      console.log(
         `${item.file}:${item.line}:${item.column}  ${item.name}  (${item.kind})`
      );
   }
   console.log(
      `Found ${unused.length} unused export(s) across ${
         new Set(unused.map(item => item.file)).size
      } file(s).`
   );
}

main();
