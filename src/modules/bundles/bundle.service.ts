import type { KeyBundle } from '@prisma/client';
import { Networks } from '@stellar/stellar-base';
import { prisma } from '../../utils/prisma.utils';
import { envConfig } from '../../config';
import { getTransaction } from '../../clients/soroban.client';
import {
   assertKeysNotPaused,
   assertPlatformNotPaused,
} from '../../middlewares/platform-pause.middleware';
import { assertPositionNotFrozen } from '../keys/key-freeze.service';
import { assertWalletNotSuspended } from '../indexer/flash-loan-guard-indexer.service';
import { resolveCreatorKeyChainRef } from '../keys/creator-keys-contract';
import { getKeyPrice } from '../keys/key-price.service';
import { submitContractCall } from '../contracts/contract.service';
import {
   discountedPrice,
   inspectBundleEnvelope,
   isProvenUnsettled,
   type BundleEnvelope,
} from './bundle-settlement';

export class BundleError extends Error {
   constructor(
      public status: number,
      public code: string,
      message: string
   ) {
      super(message);
   }
}

async function loadLegs(ids: string[], bps: number) {
   await assertPlatformNotPaused();
   await assertKeysNotPaused(ids);
   const profiles = await prisma.creatorProfile.findMany({
      where: { id: { in: ids } },
      include: {
         user: { select: { stellarWallet: { select: { address: true } } } },
      },
   });
   const legs = await Promise.all(
      ids.map(async id => {
         const key = profiles.find(profile => profile.id === id);
         if (
            !key ||
            key.status !== 'Active' ||
            key.tradingPaused ||
            key.deprecatedAt ||
            (key.supplyCap !== null && key.circulatingSupply.gte(key.supplyCap))
         ) {
            throw new BundleError(
               400,
               'BundleKeyUnavailable',
               'Inactive or untradeable key: ' + id
            );
         }
         const ref = await resolveCreatorKeyChainRef(
            id,
            key.user.stellarWallet?.address
         );
         if (!ref || ref.contractId !== envConfig.CREATOR_KEYS_CONTRACT_ID) {
            throw new BundleError(
               400,
               'BundleKeyUnavailable',
               'Key is not on the shared creator-keys contract: ' + id
            );
         }
         const original = BigInt((await getKeyPrice(id, 1)).buy.totalCost);
         return {
            key_id: id,
            creatorAddress: ref.creatorAddress,
            original_price: original.toString(),
            discounted_price: discountedPrice(original, bps).toString(),
         };
      })
   );
   if (new Set(legs.map(leg => leg.creatorAddress)).size !== legs.length) {
      throw new BundleError(
         400,
         'BundleKeyUnavailable',
         'Duplicate on-chain key'
      );
   }
   return legs;
}

async function format(bundle: KeyBundle) {
   const legs = await loadLegs(bundle.keyIds, bundle.discountBps);
   return {
      id: bundle.id,
      key_ids: bundle.keyIds,
      discount_bps: bundle.discountBps,
      expiry_at: bundle.expiryAt,
      created_at: bundle.createdAt,
      status: bundle.status,
      tx_hash: bundle.txHash,
      items: legs,
      total: legs
         .reduce((sum, leg) => sum + BigInt(leg.discounted_price), 0n)
         .toString(),
      // Quotes are indicative and cannot alter on-chain settlement.
      discount_supported: bundle.discountBps === 0,
   };
}

export async function expireBundles(now = new Date()) {
   return prisma.keyBundle.updateMany({
      where: { status: 'active', expiryAt: { lte: now } },
      data: { status: 'expired' },
   });
}

async function getBundle(id: string) {
   await prisma.keyBundle.updateMany({
      where: { id, status: 'active', expiryAt: { lte: new Date() } },
      data: { status: 'expired' },
   });
   const bundle = await prisma.keyBundle.findUnique({ where: { id } });
   if (!bundle)
      throw new BundleError(404, 'BundleNotFound', 'Bundle not found');
   return bundle;
}

export async function createBundle(
   input: { key_ids: string[]; discount_bps: number; expiry_at: Date },
   creatorWallet: string
) {
   if (input.expiry_at <= new Date())
      throw new BundleError(
         400,
         'BundleExpired',
         'Expiry must be in the future'
      );
   const legs = await loadLegs(input.key_ids, input.discount_bps);
   if (input.expiry_at <= new Date())
      throw new BundleError(
         400,
         'BundleExpired',
         'Expiry must be in the future'
      );
   const bundle = await prisma.keyBundle.create({
      data: {
         keyIds: input.key_ids,
         discountBps: input.discount_bps,
         expiryAt: input.expiry_at,
         creatorWallet,
      },
   });
   return {
      id: bundle.id,
      key_ids: bundle.keyIds,
      discount_bps: bundle.discountBps,
      expiry_at: bundle.expiryAt,
      created_at: bundle.createdAt,
      status: bundle.status,
      items: legs,
      total: legs
         .reduce((sum, leg) => sum + BigInt(leg.discounted_price), 0n)
         .toString(),
      discount_supported: bundle.discountBps === 0,
   };
}

export async function readBundle(id: string) {
   return format(await getBundle(id));
}

/**
 * Reopen only after an explicit on-chain failure or a NOT_FOUND response
 * whose retained ledger history spans the complete signed validity window.
 * A stale or incomplete RPC result never releases the reservation.
 */
async function reconcile(bundle: KeyBundle) {
   if (!bundle.txHash || bundle.status !== 'purchasing') return;
   const tx = await getTransaction(bundle.txHash);
   if (tx.txHash && tx.txHash !== bundle.txHash) return;
   if (
      tx.status === 'SUCCESS' ||
      tx.status === 'FAILED' ||
      isProvenUnsettled(tx, bundle.purchaseValidFrom, bundle.purchaseValidUntil)
   ) {
      await prisma.keyBundle.updateMany({
         where: { id: bundle.id, status: 'purchasing', txHash: bundle.txHash },
         data:
            tx.status === 'SUCCESS'
               ? { status: 'purchased', purchasedAt: new Date() }
               : {
                    status:
                       bundle.expiryAt <= new Date() ? 'expired' : 'active',
                    txHash: null,
                    buyerWallet: null,
                    purchaseValidFrom: null,
                    purchaseValidUntil: null,
                 },
      });
   }
}

export async function reconcileBundles() {
   // Keyset pagination prevents old unresolved reservations from starving
   // newer ones. Limit concurrent RPC requests without discarding later rows.
   let after: string | undefined;
   for (;;) {
      const pending = await prisma.keyBundle.findMany({
         where: {
            status: 'purchasing',
            ...(after ? { id: { gt: after } } : {}),
         },
         take: 25,
         orderBy: { id: 'asc' },
      });
      if (!pending.length) break;
      await Promise.allSettled(pending.map(reconcile));
      if (pending.length < 25) break;
      after = pending[pending.length - 1].id;
   }
}

export async function purchaseBundle(
   id: string,
   buyer: string,
   transactionXdr: string
) {
   const bundle = await getBundle(id);
   if (bundle.status === 'expired')
      throw new BundleError(410, 'BundleExpired', 'Bundle has expired');
   if (bundle.status !== 'active')
      throw new BundleError(409, 'BundleUnavailable', 'Bundle is not active');
   if (bundle.discountBps !== 0) {
      throw new BundleError(
         501,
         'BundleDiscountUnsupported',
         'The deployed atomic bundle contract does not support arbitrary discounts'
      );
   }
   await assertWalletNotSuspended(buyer);
   const legs = await loadLegs(bundle.keyIds, 0);
   await Promise.all(
      bundle.keyIds.map(key => assertPositionNotFrozen(buyer, key))
   );
   const contractId = envConfig.CREATOR_KEYS_CONTRACT_ID;
   if (!contractId)
      throw new BundleError(
         503,
         'BundleContractUnavailable',
         'Bundle contract not configured'
      );
   let envelope: BundleEnvelope;
   try {
      envelope = inspectBundleEnvelope(
         transactionXdr,
         envConfig.STELLAR_NETWORK === 'mainnet'
            ? Networks.PUBLIC
            : Networks.TESTNET,
         contractId,
         buyer,
         legs.map(leg => ({
            creatorAddress: leg.creatorAddress,
            maximum: BigInt(leg.discounted_price),
         })),
         bundle.createdAt,
         bundle.expiryAt,
         new Date()
      );
   } catch {
      throw new BundleError(
         400,
         'BundleInvalidTransaction',
         'Transaction does not match the bundle or its price/expiry limits'
      );
   }
   const { hash, validFrom, validUntil } = envelope;
   // A unique hash and a conditional state transition prevent reusing the
   // same settlement or racing two buyers through this endpoint.
   const existing = await getTransaction(hash);
   if (existing.status !== 'NOT_FOUND')
      throw new BundleError(
         409,
         'BundleTransactionUsed',
         'Transaction already submitted'
      );
   if (validUntil <= new Date())
      throw new BundleError(
         400,
         'BundleInvalidTransaction',
         'Signed transaction has expired'
      );
   const reservation = {
      status: 'purchasing',
      txHash: hash,
      buyerWallet: buyer,
      purchaseValidFrom: validFrom,
      purchaseValidUntil: validUntil,
   };
   let reserved: { count: number };
   try {
      reserved = await prisma.keyBundle.updateMany({
         where: { id, status: 'active', expiryAt: { gt: new Date() } },
         data: reservation,
      });
   } catch (error) {
      if ((error as { code?: string } | null)?.code === 'P2002')
         throw new BundleError(
            409,
            'BundleTransactionUsed',
            'Transaction already reserved for another bundle'
         );
      throw error;
   }
   if (reserved.count !== 1) {
      const current = await getBundle(id);
      if (current.status === 'expired')
         throw new BundleError(410, 'BundleExpired', 'Bundle has expired');
      throw new BundleError(
         409,
         'BundleUnavailable',
         'Bundle is no longer active'
      );
   }
   // Never submit separate leg transactions, and never mutate indexed holdings
   // here. A lost RPC response is ambiguous: retain purchasing and reconcile.
   try {
      const outcome = await submitContractCall(
         { operation: 'buy', submitterWallet: buyer, transactionXdr },
         {}
      );
      if (outcome.status === 'CONFIRMED' && outcome.txHash === hash) {
         await prisma.keyBundle.updateMany({
            where: { id, status: 'purchasing', txHash: hash },
            data: { status: 'purchased', purchasedAt: new Date() },
         });
      } else {
         await reconcile({ ...bundle, ...reservation });
      }
   } catch {
      // Retain the reservation until chain reconciliation establishes the result.
   }
   const updated = await prisma.keyBundle.findUniqueOrThrow({ where: { id } });
   if (
      updated.txHash !== hash ||
      (updated.status !== 'purchased' && updated.status !== 'purchasing')
   )
      throw new BundleError(
         409,
         'BundleSettlementFailed',
         'Atomic purchase reverted'
      );
   return { id, status: updated.status, tx_hash: hash };
}
