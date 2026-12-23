export type SwapStatus = 'pending' | 'confirmed' | 'rejected' | 'expired';

export interface SwapProposalInput {
   key_a: string;
   qty_a: number;
   wallet_a: string;
   key_b: string;
   qty_b: number;
   wallet_b: string;
   max_parity_deviation_bps: number;
}

export interface SwapProposal extends SwapProposalInput {
   id: string;
   status: SwapStatus;
   createdAt: number;
   expiresAt: number;
   txHash?: string;
}

const TEN_MINUTES_MS = 10 * 60 * 1000;

export class AtomicSwapService {
   private readonly proposals = new Map<string, SwapProposal>();
   private seq = 0;

   constructor(
      private readonly notifyWallet: (
         wallet: string,
         event: Record<string, unknown>
      ) => void = () => undefined,
      private readonly executeAtomicSwap: (
         proposal: SwapProposal
      ) => Promise<string> = async p => `swap_tx_${p.id}`
   ) {}

   proposeSwap(
      input: SwapProposalInput,
      now: number = Date.now()
   ): SwapProposal {
      const id = `swap_${++this.seq}`;
      const proposal: SwapProposal = {
         ...input,
         id,
         status: 'pending',
         createdAt: now,
         expiresAt: now + TEN_MINUTES_MS,
      };
      this.proposals.set(id, proposal);
      this.notifyWallet(input.wallet_b, {
         type: 'SWAP_PROPOSED',
         proposalId: id,
      });
      return proposal;
   }

   async confirmSwap(
      id: string,
      callerWallet: string,
      now: number = Date.now()
   ): Promise<SwapProposal> {
      const p = this.proposals.get(id);
      if (!p) throw new Error('Swap proposal not found');
      if (p.wallet_b !== callerWallet)
         throw new Error('Only counterparty wallet_b may confirm');
      if (now > p.expiresAt) {
         p.status = 'expired';
         throw new Error('Swap proposal expired');
      }
      if (p.status !== 'pending')
         throw new Error(`Cannot confirm swap in status ${p.status}`);

      p.txHash = await this.executeAtomicSwap(p);
      p.status = 'confirmed';
      return p;
   }

   rejectSwap(id: string, callerWallet: string): SwapProposal {
      const p = this.proposals.get(id);
      if (!p) throw new Error('Swap proposal not found');
      if (p.wallet_b !== callerWallet && p.wallet_a !== callerWallet) {
         throw new Error('Unauthorized');
      }
      if (p.status !== 'pending')
         throw new Error(`Cannot reject swap in status ${p.status}`);
      p.status = 'rejected';
      this.notifyWallet(p.wallet_a, { type: 'SWAP_REJECTED', proposalId: id });
      return p;
   }

   expireStaleProposals(now: number = Date.now()): number {
      let expired = 0;
      for (const p of this.proposals.values()) {
         if (p.status === 'pending' && now > p.expiresAt) {
            p.status = 'expired';
            expired += 1;
         }
      }
      return expired;
   }
}
