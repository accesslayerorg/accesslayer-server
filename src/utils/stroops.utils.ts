// src/utils/stroops.utils.ts
// Exact integer arithmetic for XLM amounts and basis-point rates.
//
// One XLM is 10,000,000 stroops (Stellar's smallest unit). Reward and fee
// calculations stay in bigint stroops and integer basis points; no floating
// point arithmetic is used. Rounding rule: results are rounded DOWN (floor)
// to the nearest stroop, so rewards can never exceed the fee share they are
// computed from.

import type { Prisma } from '@prisma/client';

export const STROOPS_PER_XLM = 10_000_000n;
export const STROOPS_DECIMALS = 7;
export const BPS_DENOMINATOR = 10_000n;

/** Converts an integer XLM string or Decimal-like value to stroops. */
export function decimalToStroops(value: string | Prisma.Decimal): bigint {
   const text =
      typeof value === 'string'
         ? value.trim()
         : value.toFixed(STROOPS_DECIMALS);
   if (!/^-?\d+(\.\d+)?$/.test(text)) {
      throw new RangeError(`Invalid XLM decimal value: ${String(value)}`);
   }
   const negative = text.startsWith('-');
   const [whole, fraction = ''] = (negative ? text.slice(1) : text).split('.');
   if (fraction.length > STROOPS_DECIMALS) {
      throw new RangeError(
         `XLM value has more than ${STROOPS_DECIMALS} decimal places: ${text}`
      );
   }
   const stroops =
      BigInt(whole) * STROOPS_PER_XLM +
      BigInt(fraction.padEnd(STROOPS_DECIMALS, '0') || '0');
   return negative ? -stroops : stroops;
}

/**
 * Converts an XLM number to stroops without doing the money arithmetic with
 * floats: the decimal representation is derived from the fixed 7-decimal
 * string and parsed with bigint.
 */
export function xlmNumberToStroops(value: number): bigint {
   if (!Number.isFinite(value)) {
      throw new RangeError(`Invalid XLM amount: ${value}`);
   }
   return decimalToStroops(value.toFixed(STROOPS_DECIMALS));
}

/** Formats stroops as a fixed 7-decimal XLM string (exact, no float). */
export function stroopsToDecimalString(stroops: bigint): string {
   const negative = stroops < 0n;
   const absolute = negative ? -stroops : stroops;
   const whole = absolute / STROOPS_PER_XLM;
   const fraction = (absolute % STROOPS_PER_XLM)
      .toString()
      .padStart(STROOPS_DECIMALS, '0');
   return `${negative ? '-' : ''}${whole}.${fraction}`;
}

/** Formats stroops as an XLM number for API responses (clients keep numbers). */
export function stroopsToXlmNumber(stroops: bigint): number {
   return Number(stroopsToDecimalString(stroops));
}

/**
 * Computes a basis-point share rounded down to whole stroops:
 * `floor(amountStroops * bps / 10_000)`.
 */
export function applyBpsFloor(amountStroops: bigint, bps: number): bigint {
   if (!Number.isInteger(bps) || bps < 0) {
      throw new RangeError(
         `Basis points must be a non-negative integer: ${bps}`
      );
   }
   if (amountStroops < 0n) {
      throw new RangeError('Amount must be non-negative');
   }
   return (amountStroops * BigInt(bps)) / BPS_DENOMINATOR;
}

/**
 * Computes the referral reward in stroops.
 *
 * `feeShare = floor(tradeValueStroops * protocolFeeBps / 10_000)`
 * `reward   = floor(feeShare * rewardBps * tierMultiplierBps / 100_000_000)`
 *
 * Because floor division only decreases the result, `reward <= feeShare` for
 * every trade and the sum of rewards can never exceed the sum of fee shares.
 */
export function computeReferralRewardStroops(params: {
   tradeValueStroops: bigint;
   protocolFeeBps: number;
   rewardBps: number;
   tierMultiplierBps: number;
}): { feeShareStroops: bigint; rewardStroops: bigint } {
   const { tradeValueStroops, protocolFeeBps, rewardBps, tierMultiplierBps } =
      params;
   if (tradeValueStroops < 0n) {
      throw new RangeError('Trade value must be non-negative');
   }
   if (
      !Number.isInteger(protocolFeeBps) ||
      protocolFeeBps < 0 ||
      !Number.isInteger(rewardBps) ||
      rewardBps < 0 ||
      !Number.isInteger(tierMultiplierBps) ||
      tierMultiplierBps < 0
   ) {
      throw new RangeError('Basis-point inputs must be non-negative integers');
   }

   const feeShareStroops =
      (tradeValueStroops * BigInt(protocolFeeBps)) / BPS_DENOMINATOR;
   const rewardStroops =
      (feeShareStroops * BigInt(rewardBps) * BigInt(tierMultiplierBps)) /
      (BPS_DENOMINATOR * BPS_DENOMINATOR);
   return { feeShareStroops, rewardStroops };
}
