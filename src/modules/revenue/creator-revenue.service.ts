import { prisma } from '../../utils/prisma.utils';

export interface RevenueTotals {
   royalties: string;
   subscription_fees: string;
   dividend_deposits: string;
   pending: string;
   claimed: string;
   total: string;
}
export interface RevenueEvent {
   type: 'royalty' | 'subscription_fee' | 'dividend_deposit' | 'withdrawal';
   amount: string;
   timestamp: string;
   txHash?: string;
   sources?: Record<string, string>;
}
export interface PaginationResult {
   items: RevenueEvent[];
   page: number;
   pageSize: number;
   total: number;
}
export interface UnsignedTransaction {
   type: 'claim_revenue';
   wallet: string;
   amount: string;
   sources: Record<string, string>;
   submit: false;
}
type EventType = RevenueEvent['type'];

export const creatorRevenueService = {
   async recordEvent(
      wallet: string,
      type: Exclude<EventType, 'withdrawal'>,
      txHash: string,
      amount: string,
      timestamp = new Date(),
      eventIndex = 0
   ): Promise<void> {
      await prisma.creatorRevenueEvent.createMany({
         data: [{ wallet, type, txHash, amount, timestamp, eventIndex }],
         skipDuplicates: true,
      });
   },
   async getCreatorRevenue(wallet: string): Promise<RevenueTotals> {
      const rows = await prisma.creatorRevenueEvent.groupBy({
         by: ['type'],
         where: { wallet },
         _sum: { amount: true },
      });
      const sums = new Map(
         rows.map(row => [row.type, BigInt(row._sum.amount?.toString() ?? '0')])
      );
      const royalties = sums.get('royalty') ?? 0n;
      const subscriptionFees = sums.get('subscription_fee') ?? 0n;
      const dividendDeposits = sums.get('dividend_deposit') ?? 0n;
      const claimed = sums.get('withdrawal') ?? 0n;
      const total = royalties + subscriptionFees + dividendDeposits;
      return {
         royalties: royalties.toString(),
         subscription_fees: subscriptionFees.toString(),
         dividend_deposits: dividendDeposits.toString(),
         pending: (total - claimed).toString(),
         claimed: claimed.toString(),
         total: total.toString(),
      };
   },
   async getRevenueHistory(
      wallet: string,
      page: number,
      pageSize: number
   ): Promise<PaginationResult> {
      const safePage = Math.max(1, page);
      const safeSize = Math.min(100, Math.max(1, pageSize));
      const [rows, total] = await Promise.all([
         prisma.creatorRevenueEvent.findMany({
            where: { wallet },
            orderBy: [{ timestamp: 'desc' }, { id: 'desc' }],
            skip: (safePage - 1) * safeSize,
            take: safeSize,
         }),
         prisma.creatorRevenueEvent.count({ where: { wallet } }),
      ]);
      return {
         items: rows.map(row => ({
            type: row.type as EventType,
            amount: row.amount.toString(),
            timestamp: row.timestamp.toISOString(),
            txHash: row.txHash,
            ...(row.sources
               ? { sources: row.sources as Record<string, string> }
               : {}),
         })),
         page: safePage,
         pageSize: safeSize,
         total,
      };
   },
   async buildWithdrawTransaction(
      wallet: string
   ): Promise<UnsignedTransaction> {
      const totals = await this.getCreatorRevenue(wallet);
      return {
         type: 'claim_revenue',
         wallet,
         amount: totals.pending,
         sources: {
            royalties: totals.royalties,
            subscription_fees: totals.subscription_fees,
            dividend_deposits: totals.dividend_deposits,
         },
         submit: false,
      };
   },
   async recordWithdrawal(
      wallet: string,
      txHash: string,
      amount: string,
      sources: Record<string, string>
   ): Promise<void> {
      await prisma.creatorRevenueEvent.createMany({
         data: [
            {
               wallet,
               type: 'withdrawal',
               amount,
               txHash,
               eventIndex: 0,
               timestamp: new Date(),
               sources,
            },
         ],
         skipDuplicates: true,
      });
   },
};
