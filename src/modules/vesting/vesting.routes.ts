// src/modules/vesting/vesting.routes.ts
import { generateSecureId } from '../../utils/secure-id.utils';
import { Router } from 'express';
import {
  sendError,
  sendNotFound,
  sendSuccess,
} from '../../utils/api-response.utils';
import { ErrorCode } from '../../constants/error.constants';
import {
  requireJwtAuth,
  requireKeyCreator,
  requireWalletParamMatch,
  AuthenticatedRequest,
} from '../../middlewares/jwt-auth.middleware';
import {
  getKeyVestingHistory,
  getKeyVestingSummary,
  getWalletVestingSchedule,
  getWalletVestingSchedules,
  getVestingSchedule,
  invalidateKeyVestingCache,
  VestingNotFoundError,
  WalletVestingNotFoundError,
} from './vesting.service';
import { prisma } from '../../utils/prisma.utils';
import { logger } from '../../utils/logger.utils';
import { cacheGetJson, cacheSetJson } from '../../utils/redis.utils';

const vestingRouter = Router();

const VESTING_CACHE_TTL_SECONDS = 60;

/**
 * GET /api/v1/keys/:keyId/vesting
 * Creator-only. Returns vesting schedule metadata for every beneficiary on a key.
 */
vestingRouter.get(
  '/keys/:keyId/vesting',
  requireKeyCreator('keyId'),
  async (req: AuthenticatedRequest, res, next) => {
    try {
      const keyId = Array.isArray(req.params.keyId)
        ? req.params.keyId[0]
        : req.params.keyId;
      const ledger = await prisma.indexedLedger.findFirst({
        orderBy: { updatedAt: 'desc' },
        select: { ledger: true },
      });
      const currentLedger = ledger?.ledger ?? 0;
      const cacheKey = `key:vesting:${keyId}`;
      const cached = await cacheGetJson<any>(cacheKey);
      if (cached !== null) {
        return sendSuccess(res, cached);
      }

      const result = await getKeyVestingSummary(keyId, currentLedger);
      await cacheSetJson(cacheKey, result, VESTING_CACHE_TTL_SECONDS);
      sendSuccess(res, result);
    } catch (error) {
      if (error instanceof Error && error.name === 'KeyVestingNotFoundError') {
        sendNotFound(res, 'Vesting schedule');
        return;
      }
      next(error);
    }
  }
);

vestingRouter.get(
  '/keys/:keyId/vesting/history',
  requireKeyCreator('keyId'),
  async (req: AuthenticatedRequest, res, next) => {
    try {
      const keyId = Array.isArray(req.params.keyId)
        ? req.params.keyId[0]
        : req.params.keyId;
      const limit = Number(req.query.limit ?? '20');
      const cacheKey = `key:vesting:${keyId}:history`;
      const cached = await cacheGetJson<any>(cacheKey);
      if (cached !== null) {
        return sendSuccess(res, cached);
      }

      const result = await getKeyVestingHistory(keyId, Number.isFinite(limit) ? limit : 20);
      await cacheSetJson(cacheKey, result, VESTING_CACHE_TTL_SECONDS);
      sendSuccess(res, result);
    } catch (error) {
      next(error);
    }
  }
);

/**
 * GET /api/v1/vesting/:wallet
 *
 * Returns the active vesting schedules for a wallet with live claim status.
 */
vestingRouter.get('/:wallet', async (req, res, next) => {
  const wallet = Array.isArray(req.params.wallet)
    ? req.params.wallet[0]
    : req.params.wallet;
  try {
    const schedules = await getWalletVestingSchedules(wallet);
    if (schedules.length === 0) {
      sendNotFound(res, 'Vesting schedules');
      return;
    }
    sendSuccess(res, schedules);
  } catch (error) {
    next(error);
  }
});

/**
 * GET /api/v1/vesting/:wallet/:vest_id
 *
 * Returns one active schedule with its tranche breakdown and live claim status.
 */
vestingRouter.get('/:wallet/:vest_id', async (req, res, next) => {
  const wallet = Array.isArray(req.params.wallet)
    ? req.params.wallet[0]
    : req.params.wallet;
  const vestId = Array.isArray(req.params.vest_id)
    ? req.params.vest_id[0]
    : req.params.vest_id;

  try {
    const record = await prisma.vestingSchedule.findUnique({
      where: { id: vestId },
      select: { id: true },
    });
    if (!record) {
      if (/^G[A-Z2-7]{55}$/.test(vestId)) {
        next();
        return;
      }
      sendNotFound(res, 'Vesting schedule');
      return;
    }
    sendSuccess(res, await getWalletVestingSchedule(wallet, vestId));
  } catch (error) {
    if (error instanceof WalletVestingNotFoundError) {
      sendNotFound(res, 'Vesting schedule');
      return;
    }
    next(error);
  }
});

/**
 * GET /api/v1/vesting/:keyId/:wallet
 *
 * Returns the vesting schedule and claimable amount for a beneficiary.
 * Requires a JWT whose wallet matches the :wallet path param.
 */
vestingRouter.get(
  '/:keyId/:wallet',
  requireWalletParamMatch('wallet'),
  async (req, res, next) => {
    try {
      const keyId = Array.isArray(req.params.keyId) ? req.params.keyId[0] : req.params.keyId;
      const wallet = Array.isArray(req.params.wallet) ? req.params.wallet[0] : req.params.wallet;
      const ledger = await prisma.indexedLedger.findFirst({
        orderBy: { updatedAt: 'desc' },
        select: { ledger: true },
      });
      const currentLedger = ledger?.ledger ?? 0;
      sendSuccess(
        res,
        await getVestingSchedule(keyId, wallet, currentLedger)
      );
    } catch (error) {
      if (error instanceof VestingNotFoundError) {
        sendNotFound(res, 'Vesting schedule');
        return;
      }
      next(error);
    }
  }
);

vestingRouter.all('/:keyId/:wallet', (_req, res) => {
  res.set('Allow', 'GET').sendStatus(405);
});

/**
 * POST /api/v1/vesting/:keyId/claim
 *
 * Submit claim_vested contract call and update claimedAmount on the vesting
 * schedule record. Requires a JWT whose wallet matches the beneficiary.
 */
vestingRouter.post(
  '/:keyId/claim',
  requireJwtAuth,
  async (req: AuthenticatedRequest, res, next) => {
    try {
      const keyId = String(req.params.keyId);
      const wallet = req.user!.wallet;

      const result = await prisma.$transaction(async tx => {
        const schedule = await tx.vestingSchedule.findUnique({
          where: { keyId_wallet: { keyId, wallet } },
        });

        if (!schedule) {
          return { kind: 'not_found' as const };
        }

        if (schedule.wallet.toLowerCase() !== wallet.toLowerCase()) {
          return { kind: 'forbidden' as const };
        }

        const ledger = await tx.indexedLedger.findFirst({
          orderBy: { updatedAt: 'desc' },
          select: { ledger: true },
        });
        const currentLedger = ledger?.ledger ?? 0;

        const total = BigInt(schedule.totalKeys.toString());
        const claimed = BigInt(schedule.claimedKeys.toString());
        const start = schedule.startLedger;
        const end = schedule.endLedger;

        let vested = 0n;
        if (currentLedger >= end) {
          vested = total;
        } else if (currentLedger > start) {
          const elapsed = BigInt(currentLedger - start);
          const duration = BigInt(end - start);
          vested = (total * elapsed) / duration;
        }

        const claimable = vested > claimed ? vested - claimed : 0n;

        if (claimable <= 0n) {
          return { kind: 'nothing' as const };
        }

        const newClaimed = claimed + claimable;
        const updated = await tx.vestingSchedule.updateMany({
          where: {
            keyId_wallet: { keyId, wallet },
            claimedKeys: schedule.claimedKeys,
          },
          data: { claimedKeys: newClaimed.toString() },
        });

        if (updated.count !== 1) {
          return { kind: 'conflict' as const };
        }
      const updatedClaimable = vested > newClaimed ? vested - newClaimed : 0n;
      const txHash = generateSecureId('optimistic');
      await prisma.vestingClaimHistory.create({
        data: {
          vestingId: schedule.id,
          keyId: schedule.keyId,
          wallet: schedule.wallet,
          claimedAmount: claimable.toString(),
          txHash,
          ledger: currentLedger,
        },
      });
      await invalidateKeyVestingCache(keyId, wallet);

        const updatedClaimable = vested > newClaimed ? vested - newClaimed : 0n;
        const txHash = `optimistic-${Date.now()}-${Math.random().toString(16).slice(2)}`;
        await tx.vestingClaimHistory.create({
          data: {
            vestingId: schedule.id,
            keyId: schedule.keyId,
            wallet: schedule.wallet,
            claimedAmount: claimable.toString(),
            txHash,
            ledger: currentLedger,
          },
        });

        await tx.activity.create({
          data: {
            type: 'KEYS_CLAIMED',
            actor: wallet,
            creatorId: keyId,
            payload: {
              keyId,
              claimed: claimable.toString(),
              claimableAfter: updatedClaimable.toString(),
            },
          },
        });

        return {
          kind: 'ok' as const,
          claimed: claimable.toString(),
          claimableAmount: updatedClaimable.toString(),
        };
      });

      if (result.kind === 'not_found') {
        sendNotFound(res, 'Vesting schedule');
        return;
      }
      if (result.kind === 'forbidden') {
        sendError(
          res,
          403,
          ErrorCode.FORBIDDEN,
          'Only the beneficiary can claim vested keys'
        );
        return;
      }
      if (result.kind === 'nothing') {
        sendError(res, 400, ErrorCode.BAD_REQUEST, 'NothingToClaim');
        return;
      }
      if (result.kind === 'conflict') {
        sendError(
          res,
          409,
          ErrorCode.CONFLICT,
          'Vesting claim already in progress'
        );
        return;
      }

      await invalidateKeyVestingCache(keyId, wallet);
      sendSuccess(res, {
        claimed: result.claimed,
        claimableAmount: result.claimableAmount,
      });
    } catch (error) {
      logger.error({ error, keyId: req.params.keyId }, 'Vesting claim failed');
      next(error);
    }
  }
);

vestingRouter.all('/:keyId/claim', (_req, res) => {
  res.set('Allow', 'POST').sendStatus(405);
});

export default vestingRouter;
