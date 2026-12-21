import type { BundleStatus, Prisma } from '@prisma/client';

/**
 * Prisma enum values as plain literals. The generated enum object is not
 * available at runtime under the suite's global `@prisma/client` mock, and
 * these are string-valued anyway, so the literals are both safer and exact.
 */
const Status = {
   active: 'active',
   purchased: 'purchased',
   expired: 'expired',
} as const satisfies Record<string, BundleStatus>;
import { prisma } from '../../utils/prisma.utils';
import { computeBuyCost } from '../../utils/pricing.utils';
import { getKeyFees } from '../keys/key-fees.service';
import { bundleBuyGateway } from './bundle-buy.service';
import { MAX_DISCOUNT_BPS } from './bundles.schemas';

const BPS_DENOMINATOR = 10_000n;

export class BundleNotFoundError extends Error {
   constructor(id: string) {
      super(`Bundle ${id} not found`);
   }
}

/** Purchase attempted after `expiryAt`. */
export class BundleExpiredError extends Error {
   constructor(id: string) {
      super(`Bundle ${id} has expired`);
   }
}

/** Purchase attempted on a bundle that is not `active` (already bought). */
export class BundleNotPurchasableError extends Error {
   constructor(id: string, status: BundleStatus) {
      super(`Bundle ${id} is ${status} and cannot be purchased`);
   }
}

/** One or more keys are missing, trading-paused or deprecated. */
export class BundleKeyNotTradeableError extends Error {
   readonly keyIds: string[];
   constructor(keyIds: string[]) {
      super(`Keys not active and tradeable: ${keyIds.join(', ')}`);
      this.keyIds = keyIds;
   }
}

export interface BundleLegPrice {
   key_id: string;
   /** Curve price including protocol fee, before the bundle discount. */
   gross_cost_stroops: string;
   /** What the buyer pays for this leg after `discount_bps`. */
   discounted_cost_stroops: string;
}

export interface BundleDetails {
   id: string;
   status: BundleStatus;
   discount_bps: number;
   expiry_at: string;
   key_ids: string[];
   legs: BundleLegPrice[];
   /** Sum of the legs before discount. */
   gross_total_stroops: string;
   /** Sum of the legs after discount: what a purchase settles for. */
   total_stroops: string;
   /** gross_total - total. */
   savings_stroops: string;
   created_by: string;
   purchased_by: string | null;
   purchased_at: string | null;
   tx_hash: string | null;
}

/**
 * Applies `discountBps` to `gross`, rounding down so the buyer is never
 * charged a fraction of a stroop more than the discount allows.
 */
function applyDiscount(gross: bigint, discountBps: number): bigint {
   return (gross * BigInt(BPS_DENOMINATOR - BigInt(discountBps))) / BPS_DENOMINATOR;
}

/**
 * Loads every key in `keyIds` and throws unless all are active and tradeable:
 * present, not trading-paused and not deprecated. Order of `keyIds` is kept.
 */
async function loadTradeableKeys(keyIds: string[]) {
   const keys = await prisma.creatorProfile.findMany({
      where: { id: { in: keyIds } },
      select: {
         id: true,
         tradingPaused: true,
         deprecatedAt: true,
         circulatingSupply: true,
      },
   });

   const byId = new Map(keys.map((key) => [key.id, key]));
   const rejected = keyIds.filter((id) => {
      const key = byId.get(id);
      return !key || key.tradingPaused || key.deprecatedAt !== null;
   });
   if (rejected.length > 0) {
      throw new BundleKeyNotTradeableError(rejected);
   }

   return keyIds.map((id) => byId.get(id)!);
}

/** Per-leg gross cost of one key at current supply, including protocol fee. */
async function priceLegs(
   keys: Array<{ id: string; circulatingSupply: Prisma.Decimal }>
): Promise<Array<{ keyId: string; grossStroops: bigint }>> {
   return Promise.all(
      keys.map(async (key) => {
         const { protocolFeeBps } = await getKeyFees(key.id);
         const gross = computeBuyCost(Number(key.circulatingSupply), 1, protocolFeeBps);
         return { keyId: key.id, grossStroops: gross };
      })
   );
}

export async function createBundle(input: {
   keyIds: string[];
   discountBps: number;
   expiryAt: Date;
   createdBy: string;
}) {
   if (input.discountBps < 0 || input.discountBps > MAX_DISCOUNT_BPS) {
      throw new RangeError('discount_bps out of range');
   }
   // Validates that every key is active and tradeable before the offer exists.
   await loadTradeableKeys(input.keyIds);

   return prisma.bundle.create({
      data: {
         keyIds: input.keyIds,
         discountBps: input.discountBps,
         expiryAt: input.expiryAt,
         createdBy: input.createdBy,
      },
   });
}

/**
 * Bundle with per-key discounted prices and the combined total. Prices are
 * read from the curve at call time, so they move with supply; the total is
 * indicative until settlement.
 */
export async function getBundleDetails(id: string): Promise<BundleDetails> {
   const bundle = await prisma.bundle.findUnique({ where: { id } });
   if (!bundle) {
      throw new BundleNotFoundError(id);
   }

   // A bundle past its expiry reads as expired even before the job sweeps it,
   // so the API never reports a stale `active`.
   const status =
      bundle.status === Status.active && bundle.expiryAt <= new Date()
         ? Status.expired
         : bundle.status;

   const keys = await prisma.creatorProfile.findMany({
      where: { id: { in: bundle.keyIds } },
      select: { id: true, circulatingSupply: true },
   });
   const byId = new Map(keys.map((key) => [key.id, key]));
   const present = bundle.keyIds
      .map((keyId) => byId.get(keyId))
      .filter((key): key is NonNullable<typeof key> => key !== undefined);

   const priced = await priceLegs(present);

   let grossTotal = 0n;
   let total = 0n;
   const legs: BundleLegPrice[] = priced.map((leg) => {
      const discounted = applyDiscount(leg.grossStroops, bundle.discountBps);
      grossTotal += leg.grossStroops;
      total += discounted;
      return {
         key_id: leg.keyId,
         gross_cost_stroops: leg.grossStroops.toString(),
         discounted_cost_stroops: discounted.toString(),
      };
   });

   return {
      id: bundle.id,
      status,
      discount_bps: bundle.discountBps,
      expiry_at: bundle.expiryAt.toISOString(),
      key_ids: bundle.keyIds,
      legs,
      gross_total_stroops: grossTotal.toString(),
      total_stroops: total.toString(),
      savings_stroops: (grossTotal - total).toString(),
      created_by: bundle.createdBy,
      purchased_by: bundle.purchasedBy,
      purchased_at: bundle.purchasedAt?.toISOString() ?? null,
      tx_hash: bundle.txHash,
   };
}

/**
 * Buys every key in the bundle in one settlement.
 *
 * The bundle is claimed first with a conditional update (`active` ->
 * `purchased`), so two concurrent buyers cannot both settle; the loser sees
 * `BundleNotPurchasableError`. If settlement then fails the claim is released
 * back to `active`, which is a database-only change and safe to undo, unlike
 * an on-chain leg. Atomicity across legs is the contract's job: the gateway
 * submits one transaction that either applies entirely or not at all.
 */
export async function purchaseBundle(input: {
   bundleId: string;
   walletAddress: string;
}): Promise<{ transactionHash: string; totalStroops: string }> {
   const bundle = await prisma.bundle.findUnique({ where: { id: input.bundleId } });
   if (!bundle) {
      throw new BundleNotFoundError(input.bundleId);
   }
   if (bundle.status !== Status.active) {
      throw new BundleNotPurchasableError(input.bundleId, bundle.status);
   }
   if (bundle.expiryAt <= new Date()) {
      // Reject on the read even if the sweep job has not run yet.
      await prisma.bundle.updateMany({
         where: { id: bundle.id, status: Status.active },
         data: { status: Status.expired },
      });
      throw new BundleExpiredError(input.bundleId);
   }

   // Re-check tradeability at purchase time: a key may have been paused or
   // deprecated since the offer was created.
   const keys = await loadTradeableKeys(bundle.keyIds);
   const priced = await priceLegs(keys);

   let total = 0n;
   const legs = priced.map((leg) => {
      const discounted = applyDiscount(leg.grossStroops, bundle.discountBps);
      total += discounted;
      return {
         keyId: leg.keyId,
         quantity: 1,
         costStroops: discounted.toString(),
      };
   });

   const claimed = await prisma.bundle.updateMany({
      where: { id: bundle.id, status: Status.active },
      data: {
         status: Status.purchased,
         purchasedBy: input.walletAddress,
         purchasedAt: new Date(),
      },
   });
   if (claimed.count === 0) {
      throw new BundleNotPurchasableError(input.bundleId, Status.purchased);
   }

   let result: { transactionHash: string };
   try {
      result = await bundleBuyGateway.submitBundleBuy({
         walletAddress: input.walletAddress,
         bundleId: bundle.id,
         legs,
         totalCostStroops: total.toString(),
      });
   } catch (error) {
      // Nothing settled, so release the claim and let the offer stand.
      await prisma.bundle.updateMany({
         where: { id: bundle.id, status: Status.purchased, txHash: null },
         data: { status: Status.active, purchasedBy: null, purchasedAt: null },
      });
      throw error;
   }

   await prisma.bundle.update({
      where: { id: bundle.id },
      data: { txHash: result.transactionHash },
   });

   return { transactionHash: result.transactionHash, totalStroops: total.toString() };
}

/**
 * Moves every `active` bundle past its expiry to `expired`. Idempotent, so
 * the background job can run as often as it likes. Returns the count moved.
 */
export async function expireDueBundles(now: Date = new Date()): Promise<number> {
   const { count } = await prisma.bundle.updateMany({
      where: { status: Status.active, expiryAt: { lte: now } },
      data: { status: Status.expired },
   });
   return count;
}
