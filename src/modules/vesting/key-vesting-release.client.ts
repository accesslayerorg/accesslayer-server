// src/modules/vesting/key-vesting-release.client.ts
// On-chain boundary for key vesting claims (#1535).
//
// Claims invoke the creator-keys contract's `claim_vested_cliff` entrypoint
// and route the signed transaction through the centralised submission
// service (`submitContractCall`) so retries, tracking and confirmation
// polling match every other server-submitted contract call.

import {
   Account,
   Address,
   Contract,
   Keypair,
   Networks,
   TransactionBuilder,
} from '@stellar/stellar-base';
import { envConfig } from '../../config';
import { resolveCreatorKeyChainRef } from '../keys/creator-keys-contract';
import { logger } from '../../utils/logger.utils';

export class VestingReleaseUnavailableError extends Error {
   constructor(message = 'Vesting release is not available') {
      super(message);
      this.name = 'VestingReleaseUnavailableError';
   }
}

export class VestingReleaseFailedError extends Error {
   constructor(message = 'On-chain vesting release failed') {
      super(message);
      this.name = 'VestingReleaseFailedError';
   }
}

export interface VestingReleaseInput {
   keyId: string;
   wallet: string;
   amount: bigint;
}

export interface VestingReleaseResult {
   txHash: string;
   ledger?: number | null;
}

export interface VestingReleaseClient {
   release(input: VestingReleaseInput): Promise<VestingReleaseResult>;
}

function networkPassphrase(): string {
   return envConfig.STELLAR_NETWORK === 'mainnet'
      ? Networks.PUBLIC
      : Networks.TESTNET;
}

/**
 * Builds and signs the `claim_vested_cliff(creator, beneficiary)` Soroban
 * transaction for the given key contract.
 */
export function buildClaimVestedCliffTransaction(input: {
   contractId: string;
   creatorWallet: string;
   beneficiaryWallet: string;
   signerSecret: string;
}): string {
   const signer = Keypair.fromSecret(input.signerSecret);
   const operation = new Contract(input.contractId).call(
      'claim_vested_cliff',
      new Address(input.creatorWallet).toScVal(),
      new Address(input.beneficiaryWallet).toScVal()
   );

   // Sequence 0 placeholder: the submission pipeline / RPC assigns the real
   // sequence, mirroring the badge-minter builder.
   const transaction = new TransactionBuilder(
      new Account(signer.publicKey(), '0'),
      { fee: '100', networkPassphrase: networkPassphrase() }
   )
      .addOperation(operation)
      .setTimeout(300)
      .build();

   transaction.sign(signer);
   return transaction.toXDR();
}

export class DefaultVestingReleaseClient implements VestingReleaseClient {
   async release(input: VestingReleaseInput): Promise<VestingReleaseResult> {
      const signerSecret = envConfig.VESTING_RELEASE_SECRET;
      if (!signerSecret) {
         throw new VestingReleaseUnavailableError(
            'VESTING_RELEASE_SECRET is not configured'
         );
      }

      const chainRef = await resolveCreatorKeyChainRef(input.keyId, null);
      if (!chainRef) {
         throw new VestingReleaseUnavailableError(
            `No creator contract found for key ${input.keyId}`
         );
      }

      const transactionXdr = buildClaimVestedCliffTransaction({
         contractId: chainRef.contractId,
         creatorWallet: chainRef.creatorAddress,
         beneficiaryWallet: input.wallet,
         signerSecret,
      });

      logger.info(
         {
            keyId: input.keyId,
            wallet: input.wallet,
            amount: input.amount.toString(),
            contractId: chainRef.contractId,
            operation: 'claim_vested_cliff',
         },
         'Submitting vesting release contract call'
      );

      // Lazy import mirrors badge-mint.client to avoid a static import cycle.
      const { submitContractCall } =
         await import('../contracts/contract.service');
      let result;
      try {
         result = await submitContractCall(
            {
               operation: 'claim',
               submitterWallet: input.wallet,
               transactionXdr,
            },
            {}
         );
      } catch (error) {
         throw new VestingReleaseFailedError(
            error instanceof Error
               ? error.message
               : 'Vesting release submission failed'
         );
      }

      if (result.status !== 'CONFIRMED') {
         throw new VestingReleaseFailedError(
            result.lastError || 'Vesting release transaction failed'
         );
      }

      return { txHash: result.txHash, ledger: result.ledger };
   }
}

export function getDefaultVestingReleaseClient(): VestingReleaseClient {
   return new DefaultVestingReleaseClient();
}
