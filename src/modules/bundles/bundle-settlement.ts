import {
   Address,
   Keypair,
   TransactionBuilder,
   xdr,
} from '@stellar/stellar-base';

import type { GetTransactionResult } from '../../clients/soroban.client';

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

export interface BundleEnvelope {
   hash: string;
   validFrom: Date;
   validUntil: Date;
}

/**
 * NOT_FOUND is not evidence of failure unless the same RPC response proves
 * the retained ledger history covers the entire signed validity window.
 * Never infer a revert from wall-clock time or a truncated history.
 * https://developers.stellar.org/docs/data/apis/rpc/api-reference/methods/getTransaction
 */
export function isProvenUnsettled(
   result: GetTransactionResult,
   validFrom: Date | null,
   validUntil: Date | null
): boolean {
   if (result.status !== 'NOT_FOUND' || !validFrom || !validUntil) return false;
   const oldest = Number(result.oldestLedgerCloseTime);
   const latest = Number(result.latestLedgerCloseTime);
   if (
      !result.oldestLedgerCloseTime ||
      !result.latestLedgerCloseTime ||
      !Number.isSafeInteger(oldest) ||
      !Number.isSafeInteger(latest) ||
      oldest <= 0 ||
      latest <= oldest ||
      !Number.isSafeInteger(result.oldestLedger) ||
      !Number.isSafeInteger(result.latestLedger) ||
      result.oldestLedger! <= 0 ||
      result.latestLedger! <= result.oldestLedger!
   )
      return false;
   const min = validFrom.getTime() / 1000;
   const max = validUntil.getTime() / 1000;
   return (
      Number.isSafeInteger(min) &&
      Number.isSafeInteger(max) &&
      min > 0 &&
      max > min &&
      oldest < min &&
      latest > max
   );
}

/** Never accept a caller-controlled operation, buyer, leg count, or price. */
export function inspectBundleEnvelope(
   envelopeXdr: string,
   network: string,
   contractId: string,
   buyer: string,
   legs: BundleLeg[],
   created: Date,
   expiry: Date,
   now: Date
): BundleEnvelope {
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
   const minTime = Number(tx.timeBounds?.minTime);
   const maxTime = Number(tx.timeBounds?.maxTime);
   if (
      !Number.isSafeInteger(minTime) ||
      minTime <= 0 ||
      minTime < Math.floor(created.getTime() / 1000) ||
      minTime > now.getTime() / 1000 ||
      !Number.isSafeInteger(maxTime) ||
      maxTime <= minTime ||
      maxTime <= now.getTime() / 1000 ||
      maxTime > Math.floor(expiry.getTime() / 1000)
   ) {
      throw new Error(
         'Transaction must have finite time bounds within the bundle validity window'
      );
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
   return {
      hash: hash.toString('hex'),
      validFrom: new Date(minTime * 1000),
      validUntil: new Date(maxTime * 1000),
   };
}
