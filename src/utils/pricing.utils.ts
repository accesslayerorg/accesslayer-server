// src/utils/pricing.utils.ts
//
// Bonding curve quotes ported from the contracts repository
// (`creator-keys/src/math.rs`: `compute_price`, `apply_percentage_fee`) with the
// same integer arithmetic and rounding. All math is `bigint`: no floating point.
//
// Per-key price at supply `s`:
//    flat       base
//    linear     base + slope * s
//    quadratic  base + slope * s^2
// A batch prices consecutive keys, one by one, and sums them.
//
// Fees use `apply_percentage_fee`: a positive amount times `bps` / 10_000,
// rounded down. A buy pays the price plus the fee; a sell receives the price
// minus the fee (so the fee rounding favours the protocol on a sell and the
// buyer on a buy, exactly as in the contract).
//
// Contract vectors shared with the contracts repository are in
// `src/__fixtures__/curve-vectors.json` and checked by `pricing.utils.test.ts`.

export type CurveKind = 'flat' | 'linear' | 'quadratic';

export interface CurveParams {
   /** Price of the first key, in stroops. */
   basePrice: bigint;
   /** Price growth per unit of supply (or per supply squared), in stroops. */
   slope: bigint;
   curve: CurveKind;
}

/**
 * Curve used for quotes when a caller does not pass one: a 1 XLM base price
 * growing by 0.1 XLM per key of supply.
 */
export const DEFAULT_CURVE: CurveParams = {
   basePrice: 10_000_000n,
   slope: 1_000_000n,
   curve: 'linear',
};

const BPS_MAX = 10_000n;
const I128_MAX = (1n << 127n) - 1n;
const U32_MAX = 4_294_967_295;

function checked(value: bigint): bigint {
   if (value > I128_MAX) {
      throw new Error('Arithmetic overflow');
   }
   return value;
}

function toCount(value: number, name: string): bigint {
   if (!Number.isInteger(value) || value < 0) {
      throw new Error('Supply and amount must be non-negative');
   }
   if (value > U32_MAX) {
      throw new Error(`${name} exceeds the contract maximum`);
   }
   return BigInt(value);
}

/** Price of `amount` consecutive keys starting at `supply` (contract `compute_price`). */
export function computeCurvePrice(
   supply: number,
   amount: number,
   params: CurveParams = DEFAULT_CURVE
): bigint {
   const start = toCount(supply, 'Supply');
   const count = toCount(amount, 'Amount');
   let total = 0n;
   for (let offset = 0n; offset < count; offset += 1n) {
      const stepSupply = start + offset;
      let component = 0n;
      if (params.curve === 'linear') {
         component = checked(params.slope * stepSupply);
      } else if (params.curve === 'quadratic') {
         component = checked(params.slope * checked(stepSupply * stepSupply));
      }
      total = checked(total + checked(params.basePrice + component));
   }
   return total;
}

/**
 * Basis-point percentage of a positive amount, rounded down (contract
 * `apply_percentage_fee`). Whole and remainder parts are computed separately,
 * as in the contract, so the result is identical for any amount that fits.
 */
export function applyPercentageFee(amount: bigint, feeBps: number): bigint {
   if (amount <= 0n) {
      return 0n;
   }
   if (!Number.isInteger(feeBps) || feeBps < 0) {
      throw new Error('feeBps must be a non-negative integer');
   }
   const bps = BigInt(feeBps);
   const whole = amount / BPS_MAX;
   const remainder = amount % BPS_MAX;
   return checked(whole * bps) + (remainder * bps) / BPS_MAX;
}

/**
 * Total XLM cost, in stroops, to buy `amount` keys at `currentSupply`: the curve
 * price plus the protocol fee.
 *
 * @param currentSupply - The current supply of keys
 * @param amount - The number of keys to buy
 * @param feeBps - The protocol fee in basis points (e.g. 500 = 5%)
 */
export function computeBuyCost(
   currentSupply: number,
   amount: number,
   feeBps: number,
   params: CurveParams = DEFAULT_CURVE
): bigint {
   const price = computeCurvePrice(currentSupply, amount, params);
   return checked(price + applyPercentageFee(price, feeBps));
}

/**
 * Net XLM payout, in stroops, for selling `amount` keys at `currentSupply`: the
 * price of the top `amount` keys on the curve minus the protocol fee. Never
 * negative.
 *
 * @param currentSupply - The current supply of keys (before the sell)
 * @param amount - The number of keys to sell
 * @param feeBps - The protocol fee in basis points (e.g. 500 = 5%)
 */
export function computeSellPayout(
   currentSupply: number,
   amount: number,
   feeBps: number,
   params: CurveParams = DEFAULT_CURVE
): bigint {
   if (amount > currentSupply && Number.isInteger(amount)) {
      throw new Error('Cannot sell more keys than the current supply');
   }
   // Selling walks the curve back down: supplies currentSupply - amount ... currentSupply - 1.
   const price = computeCurvePrice(currentSupply - amount, amount, params);
   const net = price - applyPercentageFee(price, feeBps);
   // A fee above 100% must never yield a negative payout.
   return net < 0n ? 0n : net;
}

/**
 * Current unit buy price on the bonding curve (stroops per key), including
 * the protocol fee. Used for server-side slippage validation on buys (#884).
 */
export function getBuyUnitPrice(
   currentSupply: number,
   feeBps: number,
   params: CurveParams = DEFAULT_CURVE
): bigint {
   return computeBuyCost(currentSupply, 1, feeBps, params);
}

/**
 * Current unit sell price on the bonding curve (stroops per key), net of the
 * protocol fee; 0 when supply is empty.
 */
export function getSellUnitPrice(
   currentSupply: number,
   feeBps: number,
   params: CurveParams = DEFAULT_CURVE
): bigint {
   if (currentSupply <= 0) {
      return 0n;
   }
   return computeSellPayout(currentSupply, 1, feeBps, params);
}
