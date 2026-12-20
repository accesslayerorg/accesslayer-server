import { prisma } from '../../utils/prisma.utils';
import {
   cacheGetJson,
   cacheSetJson,
   cacheInvalidate,
} from '../../utils/redis.utils';
import { logger } from '../../utils/logger.utils';
import {
   REDIS_KEYS,
   KEY_STAKING_CACHE_TTL_SECONDS,
} from '../../constants/notifications.constants';
import {
   readStakingStateFromContract,
   resolveCreatorKeyChainRef,
} from './creator-keys-contract';

export class KeyNotFoundError extends Error {
   constructor(keyId: string) {
      super(`Key not found: ${keyId}`);
      this.name = 'KeyNotFoundError';
   }
}

export interface KeyStakingPool {
   stakingPoolBalance: string;
   totalStaked: string;
   recentFeeInflow: string;
   stakerCount: number;
}

/**
 * Returns staking pool stats for a key: pool balance, total staked quantity,
 * recent protocol fee inflow (last 30 days), and staker count.
 *
 * Reads staking state from on-chain contract storage via Soroban RPC and
 * caches the response in Redis for 60 seconds.
 */
export async function getKeyStaking(keyId: string): Promise<KeyStakingPool> {
   const cacheKey = REDIS_KEYS.keyStaking(keyId);

   const cached = await cacheGetJson<KeyStakingPool>(cacheKey);
   if (cached !== null) {
      return cached;
   }

   const creator = await prisma.creatorProfile.findUnique({
      where: { id: keyId },
      select: {
         id: true,
         user: { select: { stellarWallet: { select: { address: true } } } },
      },
   });

   if (!creator) {
      throw new KeyNotFoundError(keyId);
   }

   const onChainStaking = await readStakingFromChain(
      keyId,
      creator.user?.stellarWallet?.address
   );

   const stakingPool: KeyStakingPool = {
      stakingPoolBalance: onChainStaking?.stakingPoolBalance ?? '0',
      totalStaked: onChainStaking?.totalStaked ?? '0',
      // Fee inflow needs a contract event scan (getEvents), not storage.
      recentFeeInflow: '0',
      stakerCount: onChainStaking?.stakerCount ?? 0,
   };

   await cacheSetJson(cacheKey, stakingPool, KEY_STAKING_CACHE_TTL_SECONDS);
   return stakingPool;
}

/**
 * Reads staking pool state from the creator-keys contract's persistent
 * storage via `getLedgerEntries`:
 * - stakingPoolBalance: `StakingRewardsState.pool`
 * - totalStaked: `StakingRewardsState.total_staked` plus `TotalStaked`, the
 *   same sum the contract's `get_total_staked` returns
 * - stakerCount: holders in `HolderRegistry` with a `StakedBalance` above
 *   zero (the contract does not store a count)
 *
 * Returns null when the contract is not configured or RPC fails, so the
 * caller falls back to zeroed state.
 */
async function readStakingFromChain(
   keyId: string,
   creatorWallet: string | null | undefined
): Promise<
   | (Pick<KeyStakingPool, 'stakingPoolBalance' | 'totalStaked'> & {
        stakerCount: number | null;
     })
   | null
> {
   try {
      const ref = await resolveCreatorKeyChainRef(keyId, creatorWallet);
      if (!ref) return null;

      logger.debug(
         { keyId },
         'Reading staking pool state from on-chain storage'
      );
      const state = await readStakingStateFromContract(ref);
      if (!state) return null;

      return {
         stakingPoolBalance: state.poolBalance.toString(),
         totalStaked: String(state.totalStaked),
         stakerCount: state.stakerCount,
      };
   } catch (error) {
      logger.warn(
         { error, keyId },
         'Failed to read staking pool state from on-chain storage'
      );
      return null;
   }
}

/**
 * Invalidates the staking cache for a key.
 * Called after stake, unstake, or fee collection events.
 */
export async function invalidateKeyStakingCache(keyId: string): Promise<void> {
   await cacheInvalidate(REDIS_KEYS.keyStaking(keyId));
}
