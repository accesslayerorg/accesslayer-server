import {
   Keypair,
   Networks,
   StrKey,
   TransactionBuilder,
   scValToNative,
} from '@stellar/stellar-base';
import {
   buildClaimVestedCliffTransaction,
   DefaultVestingReleaseClient,
   VestingReleaseUnavailableError,
} from './key-vesting-release.client';

jest.mock('../../config', () => ({
   envConfig: {
      STELLAR_NETWORK: 'testnet',
      VESTING_RELEASE_SECRET: undefined,
      CREATOR_KEYS_CONTRACT_ID: undefined,
   },
}));

jest.mock('../keys/creator-keys-contract', () => ({
   resolveCreatorKeyChainRef: jest.fn(),
}));

const WALLET = StrKey.encodeEd25519PublicKey(Buffer.alloc(32, 1));
const CREATOR = StrKey.encodeEd25519PublicKey(Buffer.alloc(32, 2));
const CONTRACT = StrKey.encodeContract(Buffer.alloc(32, 3));

describe('buildClaimVestedCliffTransaction', () => {
   it('builds a signed Soroban claim_vested_cliff invocation', () => {
      const signer = Keypair.random();
      const xdr = buildClaimVestedCliffTransaction({
         contractId: CONTRACT,
         creatorWallet: CREATOR,
         beneficiaryWallet: WALLET,
         signerSecret: signer.secret(),
      });

      const transaction = TransactionBuilder.fromXDR(xdr, Networks.TESTNET);
      expect(transaction.signatures).toHaveLength(1);
      expect(transaction.operations).toHaveLength(1);

      const operation = transaction.operations[0] as any;
      expect(operation.type).toBe('invokeHostFunction');
      const invocation = operation.func.invokeContract();
      expect(invocation.functionName().toString()).toBe('claim_vested_cliff');
      const args = invocation.args().map((arg: any) => scValToNative(arg));
      expect(args).toEqual([CREATOR, WALLET]);
   });
});

describe('DefaultVestingReleaseClient', () => {
   it('fails closed when the release signer is not configured', async () => {
      const client = new DefaultVestingReleaseClient();
      await expect(
         client.release({ keyId: 'key-1', wallet: WALLET, amount: 100n })
      ).rejects.toBeInstanceOf(VestingReleaseUnavailableError);
   });
});
