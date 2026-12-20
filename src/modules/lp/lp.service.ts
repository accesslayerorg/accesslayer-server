// src/modules/lp/lp.service.ts
//
// LP position and rewards API (#980).

import { prisma } from '../../utils/prisma.utils';
import { logger } from '../../utils/logger.utils';
import { buildLogFields } from '../../utils/log-fields.utils';
import * as lpRewardsContract from './lp-rewards.contract';

export class LpPositionNotFoundError extends Error {
   constructor(lpId: string) {
      super(`LP position not found: ${lpId}`);
      this.name = 'LpPositionNotFoundError';
   }
}

export interface LpPositionSummary {
   lpId: string;
   wallet: string;
   keyId: string;
   amount: string;
   sharePercent: string;
   accruedRewards: string;
   status: string;
   rewardsSource?: 'live' | 'stored';
   createdAt: string;
   updatedAt: string;
}

function toSummary(position: {
   lpId: string;
   wallet: string;
   keyId: string;
   amount: unknown;
   sharePercent: unknown;
   accruedRewards: unknown;
   status: string;
   createdAt: Date | string;
   updatedAt: Date | string;
}): LpPositionSummary {
   return {
      lpId: position.lpId,
      wallet: position.wallet,
      keyId: position.keyId,
      amount: String(position.amount),
      sharePercent: String(position.sharePercent),
      accruedRewards: String(position.accruedRewards),
      status: position.status,
      createdAt:
         position.createdAt instanceof Date
            ? position.createdAt.toISOString()
            : new Date(position.createdAt).toISOString(),
      updatedAt:
         position.updatedAt instanceof Date
            ? position.updatedAt.toISOString()
            : new Date(position.updatedAt).toISOString(),
   };
}

async function attachLiveRewards(
   summary: LpPositionSummary
): Promise<LpPositionSummary> {
   try {
      const liveRewards = await lpRewardsContract.getLpRewardsLive(
         summary.wallet,
         summary.keyId
      );
      return {
         ...summary,
         accruedRewards: liveRewards,
         rewardsSource: 'live',
      };
   } catch (error) {
      if (
         error instanceof lpRewardsContract.LpContractNotConfiguredError ||
         error instanceof lpRewardsContract.LpRewardsFetchError
      ) {
         logger.warn(
            buildLogFields({
               type: 'lp_live_rewards_fallback',
               lpId: summary.lpId,
               wallet: summary.wallet,
               keyId: summary.keyId,
               error: error instanceof Error ? error.message : String(error),
            }),
            'Failed to fetch live LP rewards; falling back to stored rewards'
         );
         return {
            ...summary,
            rewardsSource: 'stored',
         };
      }
      throw error;
   }
}

/** All active LP positions for a wallet. */
export async function getLpPositionsByWallet(
   wallet: string
): Promise<LpPositionSummary[]> {
   const positions = await prisma.lpPosition.findMany({
      where: { wallet, status: 'active' },
      orderBy: { createdAt: 'desc' },
   });
   return positions.map(toSummary);
}

/**
 * All active LP positions for a wallet with live rewards fetched from
 * the LP rewards contract. Concurrency is limited to 5 calls at a time.
 */
export async function getLpPositionsWithLiveRewards(
   wallet: string
): Promise<LpPositionSummary[]> {
   const positions = await prisma.lpPosition.findMany({
      where: { wallet, status: 'active' },
      orderBy: { createdAt: 'desc' },
   });
   const summaries = positions.map(toSummary);

   const CHUNK_SIZE = 5;
   const results: LpPositionSummary[] = [];
   for (let i = 0; i < summaries.length; i += CHUNK_SIZE) {
      const chunk = summaries.slice(i, i + CHUNK_SIZE);
      const enrichedChunk = await Promise.all(
         chunk.map(summary => attachLiveRewards(summary))
      );
      results.push(...enrichedChunk);
   }
   return results;
}

/**
 * Single LP position by lpId, scoped to the owning wallet. Throws
 * LpPositionNotFoundError both when the position doesn't exist and when it
 * exists but isn't owned by `wallet`, so ownership is never leaked via a
 * distinct error type/status.
 */
export async function getLpPositionById(
   lpId: string,
   wallet: string
): Promise<LpPositionSummary> {
   const position = await prisma.lpPosition.findUnique({ where: { lpId } });
   if (!position || position.wallet !== wallet) {
      throw new LpPositionNotFoundError(lpId);
   }
   return toSummary(position);
}

/**
 * Single LP position detail scoped to the owning wallet. If the position is
 * active, live rewards are fetched; if removed, stored rewards are returned
 * with no contract call. Throws LpPositionNotFoundError if not found or not owned.
 */
export async function getLpPositionDetailWithLiveRewards(
   positionId: string,
   wallet: string
): Promise<LpPositionSummary> {
   const position = await prisma.lpPosition.findUnique({
      where: { lpId: positionId },
   });
   if (!position || position.wallet !== wallet) {
      throw new LpPositionNotFoundError(positionId);
   }

   const summary = toSummary(position);
   if (summary.status === 'active') {
      return attachLiveRewards(summary);
   }

   return {
      ...summary,
      rewardsSource: 'stored',
   };
}

/** Default window for the APR: the last 7 days. */
export const DEFAULT_APR_WINDOW_SECONDS = 7 * 24 * 60 * 60;
/** Shortest span of history an APR is reported for; shorter is too noisy. */
export const MIN_APR_OBSERVATION_SECONDS = 60 * 60;
const SECONDS_PER_YEAR = 365 * 24 * 60 * 60;

export interface LpAprWindow {
   /** Length of the window actually used, in seconds. */
   seconds: number;
   from: string;
   to: string;
}

export interface LpPoolSummary {
   keyId: string;
   totalPoolSize: string;
   /**
    * Annualized rate of reward accrual over the recent window, in percent:
    *
    *    apr = rewards accrued in the window / pool amount
    *          * (seconds per year / window seconds) * 100
    *
    * The window is the requested one, shortened to the pool's age when the pool
    * is younger. `null` when there is not enough data: an empty pool, less than
    * an hour of history, or no accrual at all in the window (a quiet pool is
    * not reported as a high or zero yield).
    */
   estimatedApr: number | null;
   /** The window `estimatedApr` was computed over, `null` when it is `null`. */
   aprWindow: LpAprWindow | null;
}

/** Total active pool size and the windowed APR for a key. */
export async function getLpPoolSummary(
   keyId: string,
   windowSeconds: number = DEFAULT_APR_WINDOW_SECONDS,
   now: Date = new Date()
): Promise<LpPoolSummary> {
   const positions = await prisma.lpPosition.findMany({
      where: { keyId, status: 'active' },
   });

   const totalPoolSize = positions.reduce(
      (sum, p) => sum + Number(p.sharePercent),
      0
   );
   const summary: LpPoolSummary = {
      keyId,
      totalPoolSize: String(totalPoolSize),
      estimatedApr: null,
      aprWindow: null,
   };

   const poolAmount = positions.reduce((sum, p) => sum + Number(p.amount), 0);
   if (positions.length === 0 || !(poolAmount > 0)) {
      return summary;
   }

   const requestedStart = now.getTime() - windowSeconds * 1000;
   const poolStart = Math.min(
      ...positions.map(p => new Date(p.createdAt).getTime())
   );
   const start = Math.max(requestedStart, poolStart);
   const observedSeconds = (now.getTime() - start) / 1000;
   if (observedSeconds < MIN_APR_OBSERVATION_SECONDS) {
      return summary;
   }

   const accrued = await prisma.lpRewardAccrual.aggregate({
      where: { keyId, recordedAt: { gte: new Date(start), lte: now } },
      _sum: { amount: true },
      _count: { _all: true },
   });
   if (!accrued._count?._all) {
      return summary;
   }

   const rewards = Number(accrued._sum.amount ?? 0);
   return {
      ...summary,
      estimatedApr:
         (rewards / poolAmount) * (SECONDS_PER_YEAR / observedSeconds) * 100,
      aprWindow: {
         seconds: observedSeconds,
         from: new Date(start).toISOString(),
         to: now.toISOString(),
      },
   };
}
