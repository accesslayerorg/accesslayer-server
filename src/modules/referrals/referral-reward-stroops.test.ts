// Unit tests: integer-stroop referral reward arithmetic (#1419)
//
// Covers the acceptance criteria:
//   - no reward arithmetic uses floating point
//   - the sum of rewards never exceeds the fee share across many trades
//   - rounding is floor-to-stroop and documented
//   - edge values (tiny trades, max tiers, >Number.MAX_SAFE_INTEGER totals)

import {
   applyBpsFloor,
   computeReferralRewardStroops,
   decimalToStroops,
   STROOPS_PER_XLM,
   stroopsToDecimalString,
   stroopsToXlmNumber,
   xlmNumberToStroops,
} from '../../utils/stroops.utils';
import { getTierMultiplierBps } from './referrals.constants';

describe('stroop conversion helpers', () => {
   it('converts decimal XLM strings exactly to stroops', () => {
      expect(STROOPS_PER_XLM).toBe(10_000_000n);
      expect(decimalToStroops('1')).toBe(10_000_000n);
      expect(decimalToStroops('0.0000001')).toBe(1n);
      expect(decimalToStroops('12.3456789')).toBe(123_456_789n);
      expect(decimalToStroops('0.025')).toBe(250_000n);
   });

   it('rejects more than seven decimal places instead of silently rounding', () => {
      expect(() => decimalToStroops('0.00000001')).toThrow(RangeError);
   });

   it('round-trips stroops through the fixed 7-decimal string', () => {
      const stroops = 123_456_789n;
      expect(stroopsToDecimalString(stroops)).toBe('12.3456789');
      expect(stroopsToXlmNumber(stroops)).toBe(12.3456789);
      expect(stroopsToDecimalString(0n)).toBe('0.0000000');
   });

   it('parses XLM numbers through their fixed decimal string, not float math', () => {
      // 0.1 + 0.2 in floating point is 0.30000000000000004; via fixed strings
      // each trade is exactly 1,000,000 stroops.
      expect(xlmNumberToStroops(0.1)).toBe(1_000_000n);
      expect(xlmNumberToStroops(0.2)).toBe(2_000_000n);
      expect(xlmNumberToStroops(10)).toBe(100_000_000n);
   });
});

describe('computeReferralRewardStroops', () => {
   it('computes the documented 10 XLM / 500 bps / 500 bps / 1x example', () => {
      const result = computeReferralRewardStroops({
         tradeValueStroops: 100_000_000n, // 10 XLM
         protocolFeeBps: 500,
         rewardBps: 500,
         tierMultiplierBps: 10_000,
      });

      expect(result.feeShareStroops).toBe(5_000_000n); // 0.5 XLM fee
      expect(result.rewardStroops).toBe(250_000n); // 0.025 XLM reward
   });

   it('applies the 1.5x and 2x tier multipliers in basis points', () => {
      const silver = computeReferralRewardStroops({
         tradeValueStroops: 100_000_000n,
         protocolFeeBps: 500,
         rewardBps: 500,
         tierMultiplierBps: 15_000,
      });
      const gold = computeReferralRewardStroops({
         tradeValueStroops: 100_000_000n,
         protocolFeeBps: 500,
         rewardBps: 500,
         tierMultiplierBps: 20_000,
      });

      expect(silver.rewardStroops).toBe(375_000n);
      expect(gold.rewardStroops).toBe(500_000n);
   });

   it('rounds down to the nearest stroop', () => {
      // 1 stroop trade with 500 bps fee and 500 bps reward = 0.0025 stroops.
      const result = computeReferralRewardStroops({
         tradeValueStroops: 1n,
         protocolFeeBps: 500,
         rewardBps: 500,
         tierMultiplierBps: 10_000,
      });

      expect(result.feeShareStroops).toBe(0n);
      expect(result.rewardStroops).toBe(0n);
   });

   it('never produces a reward larger than the fee share or trade value', () => {
      for (const trade of [1n, 7n, 9_999n, 100_000_001n, 123_456_789_012n]) {
         for (const feeBps of [0, 1, 100, 500, 10_000]) {
            for (const rewardBps of [0, 500, 750, 1000]) {
               const { feeShareStroops, rewardStroops } =
                  computeReferralRewardStroops({
                     tradeValueStroops: trade,
                     protocolFeeBps: feeBps,
                     rewardBps,
                     tierMultiplierBps: getTierMultiplierBps(50),
                  });
               expect(rewardStroops).toBeGreaterThanOrEqual(0n);
               expect(rewardStroops).toBeLessThanOrEqual(feeShareStroops);
               expect(feeShareStroops).toBeLessThanOrEqual(trade);
            }
         }
      }
   });

   it('keeps the sum of rewards within the summed fee share across many trades', () => {
      const tradeValues = Array.from(
         { length: 5_000 },
         (_, index) => 1_000_003n + BigInt(index) * 9_973n
      );
      let totalFee = 0n;
      let totalReward = 0n;

      for (const tradeValueStroops of tradeValues) {
         const { feeShareStroops, rewardStroops } =
            computeReferralRewardStroops({
               tradeValueStroops,
               protocolFeeBps: 500,
               rewardBps: 500,
               tierMultiplierBps: 15_000,
            });
         totalFee += feeShareStroops;
         totalReward += rewardStroops;
      }

      expect(totalReward).toBeLessThanOrEqual(totalFee);
      expect(totalFee).toBeLessThanOrEqual(
         tradeValues.reduce((sum, value) => sum + value, 0n)
      );
   });

   it('matches integer math where float math would drift', () => {
      // 333,333,333 stroops x 500 bps = 16,666,666.65 -> floor 16,666,666.
      const { feeShareStroops } = computeReferralRewardStroops({
         tradeValueStroops: 333_333_333n,
         protocolFeeBps: 500,
         rewardBps: 0,
         tierMultiplierBps: 10_000,
      });
      expect(feeShareStroops).toBe(16_666_666n);

      // 1000 trades of 0.0000001 XLM each = 0.0001 XLM exactly.
      const perTrade = decimalToStroops('0.0000001');
      const sum = Array.from({ length: 10_000 }).reduce<bigint>(
         total => total + perTrade,
         0n
      );
      expect(sum).toBe(10_000n);
      expect(stroopsToDecimalString(sum)).toBe('0.0010000');
   });

   it('handles totals beyond Number.MAX_SAFE_INTEGER without precision loss', () => {
      const huge = BigInt(Number.MAX_SAFE_INTEGER) * 10_000_000n;
      const { rewardStroops } = computeReferralRewardStroops({
         tradeValueStroops: huge,
         protocolFeeBps: 500,
         rewardBps: 500,
         tierMultiplierBps: 20_000,
      });
      // floor(MAX_SAFE * 1e7 * 5/10000 * 5/10000 * 2)
      expect(rewardStroops).toBe(
         (huge * 500n * 500n * 20_000n) / (10_000n * 10_000n * 10_000n)
      );
   });

   it('rejects negative or fractional basis points', () => {
      expect(() => applyBpsFloor(100n, -1)).toThrow(RangeError);
      expect(() => applyBpsFloor(100n, 1.5)).toThrow(RangeError);
      expect(() =>
         computeReferralRewardStroops({
            tradeValueStroops: -1n,
            protocolFeeBps: 500,
            rewardBps: 500,
            tierMultiplierBps: 10_000,
         })
      ).toThrow(RangeError);
   });
});
