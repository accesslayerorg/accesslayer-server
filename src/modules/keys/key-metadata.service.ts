import { prisma } from '../../utils/prisma.utils';
import {
   cacheGetJson,
   cacheSetJson,
   cacheInvalidate,
} from '../../utils/redis.utils';
import { logger } from '../../utils/logger.utils';
import { resolvePinataGatewayUrl } from '../../utils/pinata-gateway.utils';
import {
   REDIS_KEYS,
   KEY_METADATA_CACHE_TTL_SECONDS,
} from '../../constants/notifications.constants';
import {
   readKeyMetadataFromContract,
   resolveCreatorKeyChainRef,
} from './creator-keys-contract';

export class KeyNotFoundError extends Error {
   constructor(keyId: string) {
      super(`Key not found: ${keyId}`);
      this.name = 'KeyNotFoundError';
   }
}

export interface KeyMetadata {
   name: string;
   bio: string | null;
   avatarUri: string | null;
   creatorAddress: string;
}

/**
 * Returns on-chain creator metadata for a key: name, bio, avatar_uri, and
 * the creator address. Reads from persistent contract storage via Soroban RPC
 * and caches the result in Redis for 5 minutes.
 */
export async function getKeyMetadata(keyId: string): Promise<KeyMetadata> {
   const cacheKey = REDIS_KEYS.keyMetadata(keyId);

   const cached = await cacheGetJson<KeyMetadata>(cacheKey);
   if (cached !== null) {
      return cached;
   }

   const creator = await prisma.creatorProfile.findUnique({
      where: { id: keyId },
      select: {
         id: true,
         displayName: true,
         bio: true,
         avatarUrl: true,
         userId: true,
         user: { select: { stellarWallet: { select: { address: true } } } },
      },
   });

   if (!creator) {
      throw new KeyNotFoundError(keyId);
   }

   const onChainMetadata = await readMetadataFromChain(
      keyId,
      creator.user?.stellarWallet?.address
   );

   const metadata: KeyMetadata = {
      name: onChainMetadata?.name ?? creator.displayName,
      bio: onChainMetadata?.bio ?? creator.bio,
      avatarUri: onChainMetadata?.avatarUri ?? creator.avatarUrl,
      creatorAddress: onChainMetadata?.creatorAddress ?? creator.userId,
   };

   await cacheSetJson(cacheKey, metadata, KEY_METADATA_CACHE_TTL_SECONDS);
   return metadata;
}

/**
 * Reads the key's `KeyMetadata` from the creator-keys contract's persistent
 * storage via `getLedgerEntries`. The contract's own events report
 * `description` as the bio and `image_cid` as the avatar URI, and so does
 * this reader. Returns null when the contract is not configured, the key has
 * no on-chain metadata, or RPC fails, so the caller falls back to the database.
 */
async function readMetadataFromChain(
   keyId: string,
   creatorWallet: string | null | undefined
): Promise<{
   name: string;
   bio: string | null;
   avatarUri: string | null;
   creatorAddress: string;
} | null> {
   try {
      const ref = await resolveCreatorKeyChainRef(keyId, creatorWallet);
      if (!ref) return null;

      logger.debug({ keyId }, 'Reading metadata from on-chain storage');
      const metadata = await readKeyMetadataFromContract(ref);
      if (!metadata) return null;

      return {
         name: metadata.name,
         bio: metadata.description || null,
         avatarUri: toAvatarUri(metadata.imageCid),
         creatorAddress: ref.creatorAddress,
      };
   } catch (error) {
      logger.warn(
         { error, keyId },
         'Failed to read metadata from on-chain storage'
      );
      return null;
   }
}

/** Resolves an on-chain `image_cid` to a gateway URL; full URLs pass through. */
function toAvatarUri(imageCid: string): string | null {
   const value = imageCid.trim();
   if (!value) return null;
   if (/^https?:\/\//i.test(value)) return value;
   return resolvePinataGatewayUrl(value) ?? value;
}

/**
 * Invalidates the metadata cache for a key.
 * Called when a metadata_updated event is received from the indexer.
 */
export async function invalidateKeyMetadataCache(keyId: string): Promise<void> {
   await cacheInvalidate(REDIS_KEYS.keyMetadata(keyId));
}
