import fs from 'fs';
import path from 'path';
import {
   applyPercentageFee,
   computeBuyCost,
   computeCurvePrice,
   computeSellPayout,
   CurveKind,
   getBuyUnitPrice,
   getSellUnitPrice,
} from './pricing.utils';

interface CurveVector {
   basePrice: string;
   slope: string;
   curve: string;
   supply: number;
   amount: number;
   feeBps: number;
   price: string;
   buyCost: string;
   sellPayout?: string;
}

const vectors: { vectors: CurveVector[] } = JSON.parse(
   fs.readFileSync(
      path.join(__dirname, '../__fixtures__/curve-vectors.json'),
      'utf8'
   )
);

describe('computeBuyCost', () => {
   it('amount 1 at supply 0 returns base cost only', () => {
      // 10_000_000n base + 0
      const cost = computeBuyCost(0, 1, 0);
      expect(cost).toBe(10_000_000n);
   });

   it('amount 5 at supply 10 calculates correct base cost without fees', () => {
      const cost = computeBuyCost(10, 5, 0);
      // Cost of each key:
      // 10: 10_000_000 + 10_000_000 = 20_000_000
      // 11: 10_000_000 + 11_000_000 = 21_000_000
      // 12: 10_000_000 + 12_000_000 = 22_000_000
      // 13: 10_000_000 + 13_000_000 = 23_000_000
      // 14: 10_000_000 + 14_000_000 = 24_000_000
      // sum = 110_000_000n
      expect(cost).toBe(110_000_000n);
   });

   it('includes protocol fee correctly', () => {
      // fee = 100 bps (1%)
      // Cost at 0 for 1 key is 10,000,000. 1% is 100,000. Total = 10,100,000
      const cost = computeBuyCost(0, 1, 100);
      expect(cost).toBe(10_100_000n);
   });

   it('never returns a negative value for any valid input', () => {
      const cost = computeBuyCost(100, 0, 500);
      expect(cost).toBeGreaterThanOrEqual(0n);
   });
});

describe('computeSellPayout', () => {
   it('sell of 1 key at supply 10 with 5% fee returns the correct net payout', () => {
      // Gross: price of the key at supply 9 = 10_000_000 + 9_000_000 = 19_000_000
      // Fee: 5% of 19_000_000 = 950_000
      // Net: 19_000_000 - 950_000 = 18_050_000
      const payout = computeSellPayout(10, 1, 500);
      expect(payout).toBe(18_050_000n);
   });

   it('0% fee returns the full gross payout', () => {
      const payout = computeSellPayout(10, 1, 0);
      expect(payout).toBe(19_000_000n);
   });

   it('100% fee returns 0 net payout', () => {
      const payout = computeSellPayout(10, 1, 10000);
      expect(payout).toBe(0n);
   });

   it('selling the last key (supply becomes 0) returns the base price minus fee', () => {
      // Base price at supply 0 = 10_000_000. 5% fee = 500_000. Net = 9_500_000.
      const payout = computeSellPayout(1, 1, 500);
      expect(payout).toBe(9_500_000n);
   });

   it('payout is always a non-negative integer in stroops', () => {
      const normal = computeSellPayout(10, 5, 500);
      expect(normal).toBeGreaterThanOrEqual(0n);
      expect(typeof normal).toBe('bigint');

      // A fee rate above 100% would make gross - fee negative; must clamp to 0.
      const overFee = computeSellPayout(10, 1, 20000);
      expect(overFee).toBe(0n);

      const zeroAmount = computeSellPayout(10, 0, 500);
      expect(zeroAmount).toBe(0n);
   });

   it('throws when selling more keys than the current supply', () => {
      expect(() => computeSellPayout(1, 2, 500)).toThrow();
   });
});

describe('contract curve vectors', () => {
   it.each(vectors.vectors)(
      '$curve supply=$supply amount=$amount fee=$feeBps matches the contract',
      v => {
         const params = {
            basePrice: BigInt(v.basePrice),
            slope: BigInt(v.slope),
            curve: v.curve as CurveKind,
         };
         expect(computeCurvePrice(v.supply, v.amount, params)).toBe(
            BigInt(v.price)
         );
         expect(computeBuyCost(v.supply, v.amount, v.feeBps, params)).toBe(
            BigInt(v.buyCost)
         );
         if (v.sellPayout !== undefined) {
            expect(
               computeSellPayout(v.supply, v.amount, v.feeBps, params)
            ).toBe(BigInt(v.sellPayout));
         }
      }
   );
});

describe('applyPercentageFee', () => {
   it('rounds down and returns zero for non-positive amounts', () => {
      expect(applyPercentageFee(9_999n, 1)).toBe(0n);
      expect(applyPercentageFee(10_000n, 1)).toBe(1n);
      expect(applyPercentageFee(19_999n, 5_000)).toBe(9_999n);
      expect(applyPercentageFee(0n, 500)).toBe(0n);
      expect(applyPercentageFee(-5n, 500)).toBe(0n);
   });

   it('stays exact above 2^53 where floating point would drift', () => {
      const amount = 9_007_199_254_740_993n;
      expect(applyPercentageFee(amount, 500)).toBe((amount * 500n) / 10_000n);
   });
});

describe('rounding direction', () => {
   it('rounds the buy fee down and the sell fee down, so a buyer pays at most the exact total', () => {
      // price 1 key at supply 0 = 10_000_000; 1 bps fee = 1_000 exactly. Use an
      // amount where the exact fee is fractional: base 9_999, flat, 1 bps.
      const params = {
         basePrice: 9_999n,
         slope: 0n,
         curve: 'flat' as CurveKind,
      };
      expect(computeBuyCost(0, 1, 1, params)).toBe(9_999n); // fee 0.9999 -> 0
      expect(computeSellPayout(1, 1, 1, params)).toBe(9_999n);
   });

   it('round trip never pays out more than it cost', () => {
      for (const supply of [1, 5, 50, 500]) {
         const buy = computeBuyCost(supply - 1, 1, 250);
         const sell = computeSellPayout(supply, 1, 250);
         expect(sell <= buy).toBe(true);
      }
   });
});

describe('arithmetic safety', () => {
   it('uses no floating point and rejects fractional inputs', () => {
      expect(() => computeBuyCost(1.5, 1, 0)).toThrow();
      expect(() => computeBuyCost(1, 2.5, 0)).toThrow();
      expect(() => computeBuyCost(-1, 1, 0)).toThrow();
   });

   it('throws on overflow beyond i128 like the contract', () => {
      const params = {
         basePrice: 1n << 126n,
         slope: 1n << 126n,
         curve: 'linear' as CurveKind,
      };
      expect(() => computeCurvePrice(10, 5, params)).toThrow('overflow');
   });

   it('keeps unit prices consistent with single-key quotes', () => {
      expect(getBuyUnitPrice(3, 100)).toBe(computeBuyCost(3, 1, 100));
      expect(getSellUnitPrice(3, 100)).toBe(computeSellPayout(3, 1, 100));
      expect(getSellUnitPrice(0, 100)).toBe(0n);
   });
});
