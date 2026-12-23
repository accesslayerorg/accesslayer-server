export type CandleInterval = '1m' | '5m' | '1h' | '1d';

const INTERVAL_MS: Record<CandleInterval, number> = {
   '1m': 60_000,
   '5m': 5 * 60_000,
   '1h': 60 * 60_000,
   '1d': 24 * 60 * 60_000,
};

export interface KeyTrade {
   keyId: string;
   price: number;
   amount: number;
   timestampMs: number;
}

export interface PriceCandle {
   keyId: string;
   interval: CandleInterval;
   bucketStartMs: number;
   open: number;
   high: number;
   low: number;
   close: number;
   volume: number;
}

export class PriceHistoryService {
   private readonly trades = new Map<string, KeyTrade[]>();

   recordTrade(trade: KeyTrade): void {
      const list = this.trades.get(trade.keyId) ?? [];
      list.push(trade);
      list.sort((a, b) => a.timestampMs - b.timestampMs);
      this.trades.set(trade.keyId, list);
   }

   getPriceHistory(
      keyId: string,
      interval: CandleInterval,
      limit: number = 200
   ): PriceCandle[] {
      const list = this.trades.get(keyId) ?? [];
      if (list.length === 0) return [];

      const step = INTERVAL_MS[interval];
      const buckets = new Map<number, KeyTrade[]>();
      let minBucket = Infinity;
      let maxBucket = -Infinity;

      for (const t of list) {
         const b = Math.floor(t.timestampMs / step) * step;
         if (b < minBucket) minBucket = b;
         if (b > maxBucket) maxBucket = b;
         const arr = buckets.get(b) ?? [];
         arr.push(t);
         buckets.set(b, arr);
      }

      const candles: PriceCandle[] = [];
      let prevClose = list[0].price;

      for (let b = minBucket; b <= maxBucket; b += step) {
         const group = buckets.get(b);
         if (!group || group.length === 0) {
            candles.push({
               keyId,
               interval,
               bucketStartMs: b,
               open: prevClose,
               high: prevClose,
               low: prevClose,
               close: prevClose,
               volume: 0,
            });
         } else {
            const open = group[0].price;
            const close = group[group.length - 1].price;
            let high = -Infinity;
            let low = Infinity;
            let volume = 0;
            for (const t of group) {
               if (t.price > high) high = t.price;
               if (t.price < low) low = t.price;
               volume += t.amount;
            }
            candles.push({
               keyId,
               interval,
               bucketStartMs: b,
               open,
               high,
               low,
               close,
               volume,
            });
            prevClose = close;
         }
      }

      return candles.slice(-limit);
   }
}
