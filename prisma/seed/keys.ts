// Keys: trades, holdings (KeyOwnership), price snapshots and supply.
import type { SeedContext } from './context';

export async function seedKeys(ctx: SeedContext): Promise<void> {
   const { prisma, plan, creatorIds } = ctx;
   const idOf = (handle: string) => {
      const id = creatorIds.get(handle);
      if (!id) throw new Error(`creator ${handle} was not seeded`);
      return id;
   };

   for (const t of plan.trades) {
      const data = {
         buyer: t.buyer,
         creatorId: idOf(t.handle),
         quantity: String(t.quantity),
         price: String(t.price),
         type: t.side === 'buy' ? 'single' : 'sell',
         paymentAsset: 'XLM',
      };
      await prisma.trade.upsert({
         where: {
            ledger_txHash: {
               ledger: t.ledger,
               txHash: t.txHash,
               timestamp: t.timestamp,
            },
         },
         create: {
            ...data,
            ledger: t.ledger,
            txHash: t.txHash,
            timestamp: t.timestamp,
         },
         update: data,
      });
   }

   for (const h of plan.holdings) {
      const creatorId = idOf(h.handle);
      const data = {
         balance: h.balance,
         costBasis: h.costBasisXlm,
         lastBuyAt: h.lastBuyAt,
      };
      await prisma.keyOwnership.upsert({
         where: {
            ownerAddress_creatorId: { ownerAddress: h.ownerAddress, creatorId },
         },
         create: { ownerAddress: h.ownerAddress, creatorId, ...data },
         update: data,
      });
   }

   for (const s of plan.snapshots) {
      const data = {
         currentPrice: BigInt(s.currentPrice),
         price24hAgo: BigInt(s.price24hAgo),
         lastTradeAt: s.lastTradeAt,
      };
      await prisma.creatorPriceSnapshot.upsert({
         where: { creatorId: idOf(s.handle) },
         create: { creatorId: idOf(s.handle), ...data },
         update: data,
      });
   }

   for (const [handle, circulating] of Object.entries(plan.supply)) {
      await prisma.creatorProfile.update({
         where: { id: idOf(handle) },
         data: { circulatingSupply: circulating },
      });
   }
   console.log(
      `✓ seeded ${plan.trades.length} trades, ${plan.holdings.length} holdings`
   );
}
