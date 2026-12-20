const mockRows: any[] = [];
jest.mock('../../utils/prisma.utils', () => ({
   prisma: {
      creatorRevenueEvent: {
         createMany: jest.fn(async ({ data }: any) => {
            for (const row of data)
               if (
                  !mockRows.some(
                     existing =>
                        existing.txHash === row.txHash &&
                        existing.eventIndex === row.eventIndex
                  )
               )
                  mockRows.push({ id: String(mockRows.length), ...row });
            return { count: 1 };
         }),
         groupBy: jest.fn(async ({ where }: any) =>
            [
               'royalty',
               'subscription_fee',
               'dividend_deposit',
               'withdrawal',
            ].map(type => ({
               type,
               _sum: {
                  amount: mockRows
                     .filter(
                        row => row.wallet === where.wallet && row.type === type
                     )
                     .reduce((sum, row) => sum + BigInt(row.amount), 0n)
                     .toString(),
               },
            }))
         ),
         findMany: jest.fn(async ({ where, skip, take }: any) =>
            mockRows
               .filter(row => row.wallet === where.wallet)
               .sort((a, b) => b.timestamp.getTime() - a.timestamp.getTime())
               .slice(skip, skip + take)
               .map(row => ({
                  ...row,
                  amount: { toString: () => String(row.amount) },
               }))
         ),
         count: jest.fn(
            async ({ where }: any) =>
               mockRows.filter(row => row.wallet === where.wallet).length
         ),
      },
   },
}));
import { creatorRevenueService } from './creator-revenue.service';

describe('creatorRevenueService', () => {
   beforeEach(() => {
      mockRows.length = 0;
   });
   it('persists and deduplicates indexed events and confirmed withdrawals', async () => {
      await creatorRevenueService.recordEvent(
         'W1',
         'royalty',
         'royalty-tx',
         '7'
      );
      await creatorRevenueService.recordEvent(
         'W1',
         'royalty',
         'royalty-tx',
         '7'
      );
      await creatorRevenueService.recordWithdrawal('W1', 'withdraw-tx', '2', {
         royalties: '2',
      });
      await creatorRevenueService.recordWithdrawal('W1', 'withdraw-tx', '2', {
         royalties: '2',
      });
      expect(await creatorRevenueService.getCreatorRevenue('W1')).toMatchObject(
         { royalties: '7', claimed: '2', pending: '5' }
      );
   });
   it('paginates database history and builds an unsigned transaction', async () => {
      await creatorRevenueService.recordEvent(
         'W2',
         'subscription_fee',
         'tx-a',
         '9'
      );
      const history = await creatorRevenueService.getRevenueHistory(
         'W2',
         1,
         10
      );
      expect(history).toMatchObject({ page: 1, pageSize: 10, total: 1 });
      expect(
         (await creatorRevenueService.buildWithdrawTransaction('W2')).submit
      ).toBe(false);
   });
});
