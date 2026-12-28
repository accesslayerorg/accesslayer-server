import { prisma } from '../../utils/prisma.utils';
import { cacheGetJson, cacheSetJson } from '../../utils/redis.utils';

export const SECONDARY_PRICES_CACHE_TTL_SECONDS = 30;

export interface SecondaryTradePoint {
   price: string;
   amount: string;
   timestamp: string;
}

export function secondaryPricesCacheKey(
   invoiceId: string,
   limit: number
): string {
   return `invoice:secondary-prices:${invoiceId}:history:${limit}`;
}

export function secondaryLastPriceCacheKey(invoiceId: string): string {
   return `invoice:secondary-prices:${invoiceId}:last`;
}

export function secondaryPricesCachePattern(invoiceId: string): string {
   return `invoice:secondary-prices:${invoiceId}:*`;
}

function mapTrade(row: {
   price: string;
   amount: string;
   timestamp: Date;
}): SecondaryTradePoint {
   return {
      price: row.price,
      amount: row.amount,
      timestamp: row.timestamp.toISOString(),
   };
}

/** Returns the latest N trades in chronological order for chart consumers. */
export async function getSecondaryTradePrices(
   invoiceId: string,
   limit: number
): Promise<SecondaryTradePoint[]> {
   const cacheKey = secondaryPricesCacheKey(invoiceId, limit);
   const cached = await cacheGetJson<SecondaryTradePoint[]>(cacheKey);
   if (cached) return cached;

   const rows = await prisma.secondaryTradePrice.findMany({
      where: { invoiceId },
      orderBy: [
         { timestamp: 'desc' },
         { ledger: 'desc' },
         { transactionIndex: 'desc' },
         { eventIndex: 'desc' },
      ],
      take: limit,
   });
   const trades = rows.reverse().map(mapTrade);
   await cacheSetJson(cacheKey, trades, SECONDARY_PRICES_CACHE_TTL_SECONDS);
   return trades;
}

/** Returns the most recent trade price, or null when none exists. */
export async function getLastSecondaryTradePrice(
   invoiceId: string
): Promise<{ price: string } | null> {
   const cacheKey = secondaryLastPriceCacheKey(invoiceId);
   const cached = await cacheGetJson<{ price: string | null }>(cacheKey);
   if (cached) {
      return cached.price === null ? null : { price: cached.price };
   }

   const row = await prisma.secondaryTradePrice.findFirst({
      where: { invoiceId },
      orderBy: [
         { timestamp: 'desc' },
         { ledger: 'desc' },
         { transactionIndex: 'desc' },
         { eventIndex: 'desc' },
      ],
      select: { price: true },
   });
   const result = row ? { price: row.price } : null;
   await cacheSetJson(
      cacheKey,
      { price: result?.price ?? null },
      SECONDARY_PRICES_CACHE_TTL_SECONDS
   );
   return result;
}
