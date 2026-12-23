export type DividendStatus = 'active' | 'expired' | 'fully_claimed';

export interface DividendDeclaration {
   id: string;
   keyId: string;
   totalAmount: bigint;
   totalSnapshotSupply: bigint;
   expiresAt: number;
   snapshots: Map<string, bigint>;
   claimedWallets: Set<string>;
   totalClaimed: bigint;
}

export interface ClaimableBalanceResult {
   claimable_amount: bigint;
   is_claimed: boolean;
}

export class AlreadyClaimedError extends Error {
   constructor() {
      super('AlreadyClaimed');
      this.name = 'AlreadyClaimed';
   }
}

export class DividendClaimService {
   private readonly dividends = new Map<string, DividendDeclaration>();

   constructor(
      private readonly submitClaimTx: (
         keyId: string,
         dividendId: string,
         wallet: string,
         amount: bigint
      ) => Promise<string> = async (_k, d, w) => `claim_tx_${d}_${w}`
   ) {}

   registerDividend(decl: DividendDeclaration): void {
      this.dividends.set(decl.id, decl);
   }

   getClaimableBalance(
      dividendId: string,
      wallet: string
   ): ClaimableBalanceResult {
      const div = this.dividends.get(dividendId);
      if (!div) throw new Error('Dividend not found');

      const is_claimed = div.claimedWallets.has(wallet);
      if (is_claimed || div.totalSnapshotSupply <= 0n) {
         return { claimable_amount: 0n, is_claimed };
      }
      const holderBalance = div.snapshots.get(wallet) ?? 0n;
      const claimable_amount =
         (div.totalAmount * holderBalance) / div.totalSnapshotSupply;
      return { claimable_amount, is_claimed };
   }

   async claimDividend(
      dividendId: string,
      wallet: string,
      now: number = Date.now()
   ): Promise<{ txHash: string; amount: bigint }> {
      const div = this.dividends.get(dividendId);
      if (!div) throw new Error('Dividend not found');
      if (div.claimedWallets.has(wallet)) throw new AlreadyClaimedError();
      if (now >= div.expiresAt) throw new Error('Dividend expired');

      const { claimable_amount } = this.getClaimableBalance(dividendId, wallet);
      if (claimable_amount <= 0n) throw new Error('Nothing to claim');

      const txHash = await this.submitClaimTx(
         div.keyId,
         dividendId,
         wallet,
         claimable_amount
      );
      div.claimedWallets.add(wallet);
      div.totalClaimed += claimable_amount;
      return { txHash, amount: claimable_amount };
   }

   listDividends(keyId: string, now: number = Date.now()) {
      return Array.from(this.dividends.values())
         .filter(d => d.keyId === keyId)
         .map(d => {
            let status: DividendStatus = 'active';
            if (d.totalClaimed >= d.totalAmount) status = 'fully_claimed';
            else if (now >= d.expiresAt) status = 'expired';
            return {
               id: d.id,
               keyId: d.keyId,
               totalAmount: d.totalAmount,
               totalClaimed: d.totalClaimed,
               expiresAt: d.expiresAt,
               status,
            };
         });
   }
}
