import { envConfig } from '../config';
import { logger } from './logger.utils';

interface LockEntry {
   owner: string;
   expiresAtMs: number;
}

const locks = new Map<string, LockEntry>();

export interface AcquireJobLockParams {
   name: string;
   owner: string;
   ttlMs?: number;
   nowMs?: number;
}

export interface AcquireJobLockResult {
   acquired: boolean;
   expiresAt?: string;
   holder?: string;
}

export interface RenewJobLockParams {
   name: string;
   owner: string;
   ttlMs?: number;
   nowMs?: number;
}

function normalizeRequiredKey(value: string, label: string): string {
   const trimmed = value.trim();
   if (!trimmed) {
      throw new Error(`Job lock ${label} must be a non-empty string`);
   }
   return trimmed;
}

function normalizeTtlMs(ttlMs: number): number {
   if (!Number.isFinite(ttlMs) || ttlMs <= 0) {
      throw new Error('Job lock ttlMs must be a positive finite number');
   }
   return Math.floor(ttlMs);
}

function pruneExpiredLock(name: string, nowMs: number): void {
   const existing = locks.get(name);
   if (existing && existing.expiresAtMs <= nowMs) {
      logger.warn(
         {
            lockName: name,
            previousOwner: existing.owner,
            expiredAt: new Date(existing.expiresAtMs).toISOString(),
            now: new Date(nowMs).toISOString(),
         },
         'Background job lock expired; reclaiming lock'
      );
      locks.delete(name);
   }
}

export function acquireJobLock({
   name,
   owner,
   ttlMs = envConfig.BACKGROUND_JOB_LOCK_TTL_MS,
   nowMs = Date.now(),
}: AcquireJobLockParams): AcquireJobLockResult {
   const lockName = normalizeRequiredKey(name, 'name');
   const lockOwner = normalizeRequiredKey(owner, 'owner');
   const safeTtlMs = normalizeTtlMs(ttlMs);

   pruneExpiredLock(lockName, nowMs);

   const current = locks.get(lockName);
   if (current) {
      return {
         acquired: false,
         expiresAt: new Date(current.expiresAtMs).toISOString(),
         holder: current.owner,
      };
   }

   const expiresAtMs = nowMs + safeTtlMs;
   locks.set(lockName, { owner: lockOwner, expiresAtMs });

   return {
      acquired: true,
      expiresAt: new Date(expiresAtMs).toISOString(),
   };
}

export function renewJobLock({
   name,
   owner,
   ttlMs = envConfig.BACKGROUND_JOB_LOCK_TTL_MS,
   nowMs = Date.now(),
}: RenewJobLockParams): AcquireJobLockResult {
   const lockName = normalizeRequiredKey(name, 'name');
   const lockOwner = normalizeRequiredKey(owner, 'owner');
   const safeTtlMs = normalizeTtlMs(ttlMs);

   pruneExpiredLock(lockName, nowMs);

   const current = locks.get(lockName);
   if (!current) {
      return { acquired: false };
   }

   if (current.owner !== lockOwner) {
      return {
         acquired: false,
         expiresAt: new Date(current.expiresAtMs).toISOString(),
         holder: current.owner,
      };
   }

   const expiresAtMs = nowMs + safeTtlMs;
   locks.set(lockName, { owner: lockOwner, expiresAtMs });

   return {
      acquired: true,
      expiresAt: new Date(expiresAtMs).toISOString(),
   };
}

export function releaseJobLock(
   name: string,
   owner?: string,
   nowMs: number = Date.now()
): boolean {
   const lockName = normalizeRequiredKey(name, 'name');
   pruneExpiredLock(lockName, nowMs);

   const current = locks.get(lockName);
   if (!current) return false;

   if (owner !== undefined && current.owner !== owner) {
      return false;
   }

   locks.delete(lockName);
   return true;
}

export function resetJobLocks(): void {
   locks.clear();
}
