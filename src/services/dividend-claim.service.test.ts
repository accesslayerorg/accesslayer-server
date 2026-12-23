import {
   AlreadyClaimedError,
   DividendClaimService,
} from './dividend-claim.service';

describe('DividendClaimService (#1571)', () => {
   it('computes pro-rata claimable_amount, processes claim, and rejects duplicate claims', async () => {
      const svc = new DividendClaimService();
      svc.registerDividend({
         id: 'div_1',
         keyId: 'k1',
         totalAmount: 1000n,
         totalSnapshotSupply: 100n,
         expiresAt: 10_000,
         snapshots: new Map([
            ['G_ALICE', 25n],
            ['G_BOB', 75n],
         ]),
         claimedWallets: new Set(),
         totalClaimed: 0n,
      });

      expect(svc.getClaimableBalance('div_1', 'G_ALICE')).toEqual({
         claimable_amount: 250n,
         is_claimed: false,
      });

      const claimed = await svc.claimDividend('div_1', 'G_ALICE', 1000);
      expect(claimed.amount).toBe(250n);
      expect(svc.getClaimableBalance('div_1', 'G_ALICE')).toEqual({
         claimable_amount: 0n,
         is_claimed: true,
      });

      await expect(
         svc.claimDividend('div_1', 'G_ALICE', 1500)
      ).rejects.toBeInstanceOf(AlreadyClaimedError);

      await svc.claimDividend('div_1', 'G_BOB', 2000);
      expect(svc.listDividends('k1', 2000)[0].status).toBe('fully_claimed');
   });
});
