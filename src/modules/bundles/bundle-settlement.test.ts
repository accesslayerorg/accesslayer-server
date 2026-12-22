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
import {
   discountedPrice,
   inspectBundleEnvelope,
   isProvenUnsettled,
} from './bundle-settlement';
import { createBundleSchema } from './bundle.schemas';

const buyer = Keypair.random();
const creators = [Keypair.random(), Keypair.random()];
// Build a valid contract address from arbitrary contract bytes, not a wallet.
const contract = new Contract(Address.contract(Buffer.alloc(32, 2)).toString());
const now = new Date('2026-12-21T00:00:00Z');
const created = new Date('2026-12-20T23:59:00Z');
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
      minTime?: number;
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
         minTime: options.minTime ?? Math.floor(now.getTime() / 1000),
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
      created,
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
      expect(inspect(tx)).toEqual({
         hash: tx.hash().toString('hex'),
         validFrom: now,
         validUntil: expiry,
      });
   });
   test.each([
      { amount: 2 },
      { cap: 1001n },
      { cap: -1n },
      { reverse: true },
      { functionName: 'buy_keys' },
      { expiry: 0 },
      { minTime: 0 },
      { minTime: Math.floor(created.getTime() / 1000) - 1 },
      { minTime: Math.floor(now.getTime() / 1000) + 1 },
      { expiry: Math.floor(expiry.getTime() / 1000) + 1 },
      { signer: Keypair.random() },
   ])('rejects tampering with signed settlement: %o', options => {
      expect(() => inspect(transaction(options))).toThrow();
   });
});

describe('ledger-backed proof of non-settlement', () => {
   const full = {
      status: 'NOT_FOUND' as const,
      oldestLedger: 10,
      latestLedger: 150,
      oldestLedgerCloseTime: String(now.getTime() / 1000 - 1),
      latestLedgerCloseTime: String(expiry.getTime() / 1000 + 1),
   };
   test('allows recovery only with complete retained history and a closed validity window', () => {
      expect(isProvenUnsettled(full, now, expiry)).toBe(true);
   });
   test.each([
      { oldestLedgerCloseTime: String(now.getTime() / 1000) },
      { latestLedgerCloseTime: String(expiry.getTime() / 1000) },
      { oldestLedgerCloseTime: undefined },
      { latestLedgerCloseTime: 'not-a-time' },
      { latestLedger: 9 },
      { oldestLedger: undefined },
      { status: 'SUCCESS' as const },
      { status: 'FAILED' as const },
   ])(
      'never releases based on incomplete or non-missing history: %o',
      patch => {
         expect(isProvenUnsettled({ ...full, ...patch }, now, expiry)).toBe(
            false
         );
      }
   );
   test('legacy reservation without bounds stays locked', () => {
      expect(isProvenUnsettled(full, null, expiry)).toBe(false);
      expect(isProvenUnsettled(full, now, null)).toBe(false);
   });
});
