import {
   Account,
   Address,
   Contract,
   Keypair,
   Networks,
   TransactionBuilder,
   nativeToScVal,
   xdr,
} from '@stellar/stellar-base';
import { discountedPrice, inspectBundleEnvelope } from './bundle-settlement';
import { createBundleSchema } from './bundle.schemas';

const buyer = Keypair.random();
const creators = [Keypair.random(), Keypair.random()];
// Build a valid contract address from arbitrary contract bytes, not a wallet.
const contract = new Contract(Address.contract(Buffer.alloc(32, 2)).toString());
const now = new Date('2026-12-21T00:00:00Z');
const expiry = new Date('2026-12-21T00:10:00Z');
const legs = creators.map(creator => ({
   creatorAddress: creator.publicKey(),
   maximum: 1000n,
}));

function transaction(
   options: {
      amount?: number;
      cap?: bigint;
      functionName?: string;
      expiry?: number;
      signer?: Keypair;
      reverse?: boolean;
   } = {}
) {
   const items = (options.reverse ? [...creators].reverse() : creators).map(
      creator =>
         xdr.ScVal.scvMap([
            new xdr.ScMapEntry({
               key: xdr.ScVal.scvSymbol('amount'),
               val: nativeToScVal(options.amount ?? 1, { type: 'u32' }),
            }),
            new xdr.ScMapEntry({
               key: xdr.ScVal.scvSymbol('key_id'),
               val: Address.fromString(creator.publicKey()).toScVal(),
            }),
            new xdr.ScMapEntry({
               key: xdr.ScVal.scvSymbol('max_price'),
               val: nativeToScVal(options.cap ?? 1000n, { type: 'i128' }),
            }),
         ])
   );
   const tx = new TransactionBuilder(new Account(buyer.publicKey(), '0'), {
      fee: '100',
      networkPassphrase: Networks.TESTNET,
      timebounds: {
         minTime: 0,
         maxTime: options.expiry ?? Math.floor(expiry.getTime() / 1000),
      },
   })
      .addOperation(
         contract.call(
            options.functionName ?? 'bundle_buy',
            Address.fromString(buyer.publicKey()).toScVal(),
            xdr.ScVal.scvVec(items)
         )
      )
      .build();
   tx.sign(options.signer ?? buyer);
   return tx;
}

function inspect(tx: ReturnType<typeof transaction>) {
   return inspectBundleEnvelope(
      tx.toXDR(),
      Networks.TESTNET,
      contract.contractId(),
      buyer.publicKey(),
      legs,
      expiry,
      now
   );
}

describe('bundle settlement boundary', () => {
   test('discounts use exact integer stroops', () => {
      expect(discountedPrice(10001n, 1000)).toBe(9001n);
      expect(discountedPrice(10001n, 0)).toBe(10001n);
      expect(discountedPrice(10001n, 10_000)).toBe(0n);
      expect(() => discountedPrice(10n, 10_001)).toThrow();
   });
   test('rejects duplicate or too many keys', () => {
      const body = {
         key_ids: ['first', 'second'],
         discount_bps: 500,
         expiry_at: expiry.toISOString(),
      };
      expect(createBundleSchema.safeParse(body).success).toBe(true);
      expect(
         createBundleSchema.safeParse({ ...body, key_ids: ['first', 'first'] })
            .success
      ).toBe(false);
      expect(
         createBundleSchema.safeParse({
            ...body,
            key_ids: Array.from({ length: 11 }, (_, i) => String(i)),
         }).success
      ).toBe(false);
   });
   test('accepts a single signed invocation that matches every leg', () => {
      const tx = transaction();
      expect(inspect(tx)).toBe(tx.hash().toString('hex'));
   });
   test.each([
      { amount: 2 },
      { cap: 1001n },
      { cap: -1n },
      { reverse: true },
      { functionName: 'buy_keys' },
      { expiry: 0 },
      { expiry: Math.floor(expiry.getTime() / 1000) + 1 },
      { signer: Keypair.random() },
   ])('rejects tampering with signed settlement: %o', options => {
      expect(() => inspect(transaction(options))).toThrow();
   });
});
