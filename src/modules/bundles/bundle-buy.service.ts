/**
 * Settlement adapter for atomic bundle purchases (issue #1536).
 *
 * A bundle is bought in ONE on-chain transaction, not as a loop of single
 * buys. That is the only way the issue's "rolls back fully if any single key
 * buy fails" requirement can hold: `buyGateway.submitBuy` settles on-chain
 * (see `src/modules/creator/buy.service.ts`, and the note in
 * `buy.controller.ts` that on-chain settlement is the transaction boundary
 * for buys), so once one leg has settled the server cannot undo it. Selling a
 * completed leg back is a compensating trade, not a rollback: it costs fees
 * and slippage, and can itself fail, leaving the buyer worse off than if
 * nothing had happened.
 *
 * Delegating the whole bundle to a single contract call keeps atomicity where
 * it can actually be enforced. It also matches what the indexer already
 * expects: `BundleExecutedEvent` in
 * `src/modules/indexer/bundle-trade-indexer.service.ts` decodes one event
 * carrying every leg, which is the shape a single bundle transaction emits.
 *
 * Like `BuyGateway`, the concrete adapter is wired at deploy time; the
 * default throws rather than pretending to settle.
 */
export interface BundleBuyGateway {
   /**
    * Executes every leg of `bundleId` in a single transaction. Resolves only
    * if all legs settled; rejects if the transaction failed, in which case no
    * leg settled and there is nothing to unwind.
    */
   submitBundleBuy(input: {
      walletAddress: string;
      bundleId: string;
      legs: Array<{ keyId: string; quantity: number; costStroops: string }>;
      totalCostStroops: string;
   }): Promise<{ transactionHash: string }>;
}

export const bundleBuyGateway: BundleBuyGateway = {
   async submitBundleBuy() {
      throw new Error('Stellar bundle buy adapter is not configured');
   },
};
