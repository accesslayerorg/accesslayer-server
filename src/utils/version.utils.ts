// src/utils/version.utils.ts
// Runtime version and commit metadata resolution (#1455).
//
// Complexity: O(1) time and O(1) space per call after lazy one-time resolution.

import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import path from 'node:path';

export interface BuildMetadata {
   version: string;
   commit: string;
}

let cachedMetadata: BuildMetadata | null = null;

function readPackageVersion(): string {
   try {
      const pkgPath = path.resolve(process.cwd(), 'package.json');
      const pkg = JSON.parse(readFileSync(pkgPath, 'utf8')) as {
         version?: unknown;
      };
      return typeof pkg.version === 'string' && pkg.version.trim().length > 0
         ? pkg.version.trim()
         : '0.0.0';
   } catch {
      return '0.0.0';
   }
}

function readGitCommit(): string {
   const fromEnv =
      process.env.GIT_COMMIT_SHA ||
      process.env.APP_COMMIT_SHA ||
      process.env.GITHUB_SHA ||
      process.env.VERCEL_GIT_COMMIT_SHA;

   if (fromEnv && fromEnv.trim().length > 0) {
      return fromEnv.trim().slice(0, 12);
   }

   try {
      return execFileSync('git', ['rev-parse', '--short=12', 'HEAD'], {
         encoding: 'utf8',
         stdio: ['ignore', 'pipe', 'ignore'],
      }).trim();
   } catch {
      return 'unknown';
   }
}

/**
 * Resolve running server version and git commit SHA once and cache in memory.
 */
export function getBuildMetadata(): BuildMetadata {
   if (cachedMetadata) {
      return cachedMetadata;
   }

   const version =
      process.env.APP_VERSION?.trim() || readPackageVersion();
   const commit = readGitCommit();

   cachedMetadata = { version, commit };
   return cachedMetadata;
}

/** Clear cached metadata (intended for unit tests). */
export function resetBuildMetadataCache(): void {
   cachedMetadata = null;
}
