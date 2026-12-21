import {
   Address,
   Keypair,
   TransactionBuilder,
   xdr,
} from '@stellar/stellar-base';

export interface BundleLeg {
   creatorAddress: string;
   maximum: bigint;
}

/** Prices use integer stroops and a per-leg, round-down discount. */
export function discountedPrice(price: bigint, bps: number): bigint {
   if (price < 0n || !Number.isInteger(bps) || bps < 0 || bps > 10_000) {
      throw new Error('Invalid price or discount');
   }
   return price - (price * BigInt(bps)) / 10_000n;
}

/** Never accept a caller-controlled operation, buyer, leg count, or price. */
export function inspectBundleEnvelope(
   envelopeXdr: string,
   network: string,
   contractId: string,
   buyer: string,
   legs: BundleLeg[],
   expiry: Date,
   now: Date
): string {
   const tx = TransactionBuilder.fromXDR(envelopeXdr, network);
   if (
      'innerTransaction' in tx ||
      tx.source !== buyer ||
      tx.operations.length !== 1
   ) {
      throw new Error('Expected one buyer-sourced transaction');
   }
   const hash = tx.hash();
   if (
      !tx.signatures.some(signature =>
         Keypair.fromPublicKey(buyer).verify(hash, signature.signature())
      )
   ) {
      throw new Error('Buyer signature required');
   }
   const maxTime = Number(tx.timeBounds?.maxTime);
   if (
      !Number.isSafeInteger(maxTime) ||
      maxTime <= now.getTime() / 1000 ||
      maxTime > Math.floor(expiry.getTime() / 1000)
   ) {
      throw new Error('Transaction must expire no later than the bundle');
   }
   const op = tx.operations[0];
   if (
      op.type !== 'invokeHostFunction' ||
      op.func.switch().name !== 'hostFunctionTypeInvokeContract' ||
      (op.source && op.source !== buyer)
   ) {
      throw new Error('Expected one contract invocation');
   }
   const invoke = op.func.invokeContract();
   if (
      Address.fromScAddress(invoke.contractAddress()).toString() !==
         contractId ||
      invoke.functionName().toString() !== 'bundle_buy'
   ) {
      throw new Error('Wrong bundle contract or function');
   }
   const args = invoke.args();
   if (
      args.length !== 2 ||
      Address.fromScVal(args[0]).toString() !== buyer ||
      args[1].switch() !== xdr.ScValType.scvVec()
   ) {
      throw new Error('Wrong bundle arguments');
   }
   const items = args[1].vec() ?? [];
   if (items.length !== legs.length) throw new Error('Wrong bundle leg count');
   for (let i = 0; i < legs.length; i++) {
      const fields = items[i].map() ?? [];
      const field = new Map(
         fields.map(entry => [entry.key().sym().toString(), entry.val()])
      );
      const key = field.get('key_id');
      const amount = field.get('amount');
      const max = field.get('max_price');
      if (
         fields.length !== 3 ||
         !key ||
         !amount ||
         !max ||
         Address.fromScVal(key).toString() !== legs[i].creatorAddress ||
         amount.switch() !== xdr.ScValType.scvU32() ||
         amount.u32() !== 1 ||
         max.switch() !== xdr.ScValType.scvI128()
      ) {
         throw new Error('Wrong bundle leg');
      }
      const value = max.i128();
      const cap =
         (BigInt(value.hi().toString()) << 64n) + BigInt(value.lo().toString());
      if (cap <= 0n || cap > legs[i].maximum)
         throw new Error('Invalid bundle leg price ceiling');
   }
   return hash.toString('hex');
}
