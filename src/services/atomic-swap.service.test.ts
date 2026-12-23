import { AtomicSwapService } from './atomic-swap.service';

describe('AtomicSwapService (#1569)', () => {
   it('proposes, notifies wallet_b, and confirms on-chain swap', async () => {
      const notify = jest.fn();
      const exec = jest.fn(async () => 'tx_swap_123');
      const svc = new AtomicSwapService(notify, exec);

      const proposal = svc.proposeSwap(
         {
            key_a: 'kA',
            qty_a: 2,
            wallet_a: 'GA',
            key_b: 'kB',
            qty_b: 5,
            wallet_b: 'GB',
            max_parity_deviation_bps: 100,
         },
         1000
      );

      expect(proposal.status).toBe('pending');
      expect(notify).toHaveBeenCalledWith('GB', {
         type: 'SWAP_PROPOSED',
         proposalId: proposal.id,
      });

      const confirmed = await svc.confirmSwap(proposal.id, 'GB', 2000);
      expect(confirmed.status).toBe('confirmed');
      expect(confirmed.txHash).toBe('tx_swap_123');
      expect(exec).toHaveBeenCalledTimes(1);
   });

   it('rejects and expires stale proposals after 10 minutes', async () => {
      const notify = jest.fn();
      const svc = new AtomicSwapService(notify);
      const p1 = svc.proposeSwap(
         {
            key_a: 'kA',
            qty_a: 1,
            wallet_a: 'GA',
            key_b: 'kB',
            qty_b: 1,
            wallet_b: 'GB',
            max_parity_deviation_bps: 50,
         },
         0
      );
      expect(svc.rejectSwap(p1.id, 'GB').status).toBe('rejected');
      expect(notify).toHaveBeenCalledWith('GA', {
         type: 'SWAP_REJECTED',
         proposalId: p1.id,
      });

      const p2 = svc.proposeSwap(
         {
            key_a: 'kA',
            qty_a: 1,
            wallet_a: 'GA',
            key_b: 'kB',
            qty_b: 1,
            wallet_b: 'GB',
            max_parity_deviation_bps: 50,
         },
         0
      );
      await expect(
         svc.confirmSwap(p2.id, 'GB', 11 * 60 * 1000)
      ).rejects.toThrow(/expired/i);
   });
});
