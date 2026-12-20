import { prisma } from '../../utils/prisma.utils';
import {
   cacheGetJson,
   cacheSetJson,
   cacheInvalidate,
} from '../../utils/redis.utils';
import { logger } from '../../utils/logger.utils';
import {
   REDIS_KEYS,
   KEY_AUCTION_CACHE_TTL_SECONDS,
} from '../../constants/notifications.constants';
import {
   readAuctionConfigFromContract,
   resolveCreatorKeyChainRef,
} from './creator-keys-contract';

export class KeyNotFoundError extends Error {
   constructor(keyId: string) {
      super(`Key not found: ${keyId}`);
      this.name = 'KeyNotFoundError';
   }
}

export type AuctionStatus = 'not_configured' | 'active' | 'completed';

export interface KeyAuction {
   auctionPrice: string;
   auctionSupply: number;
   auctionSold: number;
   auctionStatus: AuctionStatus;
}

/**
 * Reads auction state for a creator key from on-chain contract storage
 * via Soroban RPC, falling back to database state.
 *
 * Auction status semantics:
 * - not_configured: no auction has been set up for this key
 * - active: auction supply > 0 and auctionSold < auctionSupply
 * - completed: auctionSold >= auctionSupply
 */
export async function getKeyAuction(keyId: string): Promise<KeyAuction> {
   const cacheKey = REDIS_KEYS.keyAuction(keyId);

   const cached = await cacheGetJson<KeyAuction>(cacheKey);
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

   const auction = await readAuctionFromChain(
      keyId,
      creator.user?.stellarWallet?.address
   );

   if (auction) {
      await cacheSetJson(cacheKey, auction, KEY_AUCTION_CACHE_TTL_SECONDS);
      return auction;
   }

   const fallback: KeyAuction = {
      auctionPrice: '0',
      auctionSupply: 0,
      auctionSold: 0,
      auctionStatus: 'not_configured',
   };

   await cacheSetJson(cacheKey, fallback, KEY_AUCTION_CACHE_TTL_SECONDS);
   return fallback;
}

/**
 * Reads the key's `AuctionConfig` from the creator-keys contract's persistent
 * storage via `getLedgerEntries`. A key with no auction entry on-chain is
 * reported as `not_configured`. Returns null when the contract is not
 * configured or RPC fails, so the caller falls back to the default state.
 */
async function readAuctionFromChain(
   keyId: string,
   creatorWallet: string | null | undefined
): Promise<KeyAuction | null> {
   try {
      const ref = await resolveCreatorKeyChainRef(keyId, creatorWallet);
      if (!ref) return null;

      logger.debug({ keyId }, 'Reading auction state from on-chain storage');
      const config = await readAuctionConfigFromContract(ref);
      if (config === undefined) return null;
      if (config === null) {
         return {
            auctionPrice: '0',
            auctionSupply: 0,
            auctionSold: 0,
            auctionStatus: 'not_configured',
         };
      }

      return {
         auctionPrice: config.auctionPrice.toString(),
         auctionSupply: config.auctionSupply,
         auctionSold: config.auctionSold,
         auctionStatus: toAuctionStatus(
            config.auctionSupply,
            config.auctionSold
         ),
      };
   } catch (error) {
      logger.warn(
         { error, keyId },
         'Failed to read auction state from on-chain storage'
      );
      return null;
   }
}

function toAuctionStatus(supply: number, sold: number): AuctionStatus {
   if (supply <= 0) return 'not_configured';
   return sold >= supply ? 'completed' : 'active';
}

/**
 * Invalidates the auction cache for a key.
 * Called after an auction buy modifies the sold count.
 */
export async function invalidateKeyAuctionCache(keyId: string): Promise<void> {
   await cacheInvalidate(REDIS_KEYS.keyAuction(keyId));
}
