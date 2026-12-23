import { PriceHistoryService } from './price-history.service';

describe('PriceHistoryService (#1572)', () => {
   it('aggregates OHLCV candles and forward-fills empty buckets in ascending order', () => {
      const svc = new PriceHistoryService();
      const h = 60 * 60_000;

      svc.recordTrade({
         keyId: 'k1',
         price: 10,
         amount: 2,
         timestampMs: h + 1_000,
      });
      svc.recordTrade({
         keyId: 'k1',
         price: 15,
         amount: 3,
         timestampMs: h + 2_000,
      });
      svc.recordTrade({
         keyId: 'k1',
         price: 12,
         amount: 1,
         timestampMs: h + 3_000,
      });
      // Skip bucket 2*h; trade in bucket 3*h
      svc.recordTrade({
         keyId: 'k1',
         price: 14,
         amount: 4,
         timestampMs: 3 * h + 500,
      });

      const candles = svc.getPriceHistory('k1', '1h', 200);
      expect(candles).toHaveLength(3);
      expect(candles[0]).toMatchObject({
         open: 10,
         high: 15,
         low: 10,
         close: 12,
         volume: 6,
      });
      expect(candles[1]).toMatchObject({
         open: 12,
         high: 12,
         low: 12,
         close: 12,
         volume: 0,
      });
      expect(candles[2]).toMatchObject({
         open: 14,
         high: 14,
         low: 14,
         close: 14,
         volume: 4,
      });
   });
});
