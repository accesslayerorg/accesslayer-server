// src/modules/keys/creator-keys-contract.test.ts
//
// Decoding and storage-key tests against ledger entries recorded from the
// creator-keys contract (see __fixtures__/creator-keys-ledger-entries.json).

jest.mock('../../utils/prisma.utils', () => ({
   prisma: {
      registeredKey: {
         findFirst: jest.fn(),
      },
   },
}));

import { xdr } from '@stellar/stellar-base';
import { prisma } from '../../utils/prisma.utils';
import { envConfig } from '../../config';
import {
   buildContractDataLedgerKey,
   decodeContractDataValue,
} from '../../utils/contract-storage.utils';
import {
   creatorKeysStorageKeys,
   decodeAuctionConfig,
   decodeKeyMetadata,
   decodeStakingRewardsState,
   readAuctionConfigFromContract,
   readKeyMetadataFromContract,
   readStakingStateFromContract,
   resolveCreatorKeyChainRef,
   type CreatorKeyChainRef,
} from './creator-keys-contract';
import {
   answerFromFixture,
   creatorKeysFixture as fixture,
   fixtureEntry,
   fixtureTransport,
} from './__fixtures__/creator-keys-rpc';

const ref: CreatorKeyChainRef = {
   contractId: fixture.contractId,
   creatorAddress: fixture.creator,
};
const views = fixture.contractViews;
const { stakedLocked, stakedSimple } = fixture.holders;

const findFirst = prisma.registeredKey.findFirst as jest.Mock;

/** Transport that answers from the fixture minus the given storage keys. */
function fixtureTransportWithout(...storageKeys: string[]) {
   const removed = new Set(
      fixture.entries
         .filter(e => storageKeys.includes(e.storageKey))
         .map(e => e.key)
   );
   return jest.fn(async (_url: string, body: unknown) => {
      const request = body as { params: { keys: string[] } };
      return answerFromFixture({
         ...request,
         params: { keys: request.params.keys.filter(k => !removed.has(k)) },
      });
   });
}

describe('creator-keys-contract', () => {
   beforeEach(() => {
      jest.clearAllMocks();
      findFirst.mockResolvedValue(null);
   });

   describe('storage keys match the contract', () => {
      it.each([
         ['md', () => creatorKeysStorageKeys.metadata(fixture.creator)],
         [
            'AuctionConfig',
            () => creatorKeysStorageKeys.auctionConfig(fixture.creator),
         ],
         [
            'StakingRewardsPool',
            () => creatorKeysStorageKeys.stakingRewardsPool(fixture.creator),
         ],
         [
            'TotalStaked',
            () => creatorKeysStorageKeys.totalStaked(fixture.creator),
         ],
         [
            'HolderRegistry',
            () => creatorKeysStorageKeys.holderRegistry(fixture.creator),
         ],
      ])('builds the recorded %s ledger key', (storageKey, build) => {
         expect(buildContractDataLedgerKey(fixture.contractId, build())).toBe(
            fixtureEntry(storageKey).key
         );
      });

      it('builds the recorded StakedBalance ledger keys', () => {
         const recorded = fixture.entries
            .filter(e => e.storageKey === 'StakedBalance')
            .map(e => e.key)
            .sort();
         const built = [stakedLocked, stakedSimple]
            .map(holder =>
               buildContractDataLedgerKey(
                  fixture.contractId,
                  creatorKeysStorageKeys.stakedBalance(fixture.creator, holder)
               )
            )
            .sort();
         expect(built).toEqual(recorded);
      });
   });

   describe('decoders', () => {
      it('decodes KeyMetadata as get_key_metadata returns it', () => {
         const metadata = decodeKeyMetadata(
            decodeContractDataValue(fixtureEntry('md').xdr)
         );
         expect(metadata).toEqual({
            name: views.get_key_metadata.name,
            symbol: views.get_key_metadata.symbol,
            description: views.get_key_metadata.description,
            imageCid: views.get_key_metadata.image_cid,
         });
      });

      it('decodes AuctionConfig as get_auction_config returns it', () => {
         const config = decodeAuctionConfig(
            decodeContractDataValue(fixtureEntry('AuctionConfig').xdr)
         );
         expect(config).toEqual({
            auctionPrice: BigInt(views.get_auction_config.auction_price),
            auctionSupply: views.get_auction_config.auction_supply,
            auctionSold: views.get_auction_config.auction_sold,
         });
      });

      it('decodes StakingRewardsState', () => {
         const state = decodeStakingRewardsState(
            decodeContractDataValue(fixtureEntry('StakingRewardsPool').xdr)
         );
         expect(state?.pool).toBe(BigInt(views.get_staking_rewards_pool));
         expect(state?.totalStaked).toBe(views.get_staked_balance.stakedLocked);
      });

      it('reads missing StakingRewardsState fields as zero, like the contract', () => {
         const legacy = xdr.ScVal.scvMap([
            new xdr.ScMapEntry({
               key: xdr.ScVal.scvSymbol('pool'),
               val: xdr.ScVal.scvI128(
                  new xdr.Int128Parts({
                     hi: xdr.Int64.fromString('0'),
                     lo: xdr.Uint64.fromString('9'),
                  })
               ),
            }),
         ]);
         expect(decodeStakingRewardsState(legacy)).toEqual({
            pool: 9n,
            totalStaked: 0,
            totalWeight: 0n,
         });
      });

      it('rejects values with an unexpected layout', () => {
         const wrong = xdr.ScVal.scvU32(1);
         expect(decodeKeyMetadata(wrong)).toBeNull();
         expect(decodeAuctionConfig(wrong)).toBeNull();
         expect(decodeStakingRewardsState(wrong)).toBeNull();
         expect(
            decodeAuctionConfig(
               xdr.ScVal.scvMap([
                  new xdr.ScMapEntry({
                     key: xdr.ScVal.scvSymbol('auction_supply'),
                     val: xdr.ScVal.scvU32(5),
                  }),
               ])
            )
         ).toBeNull();
      });
   });

   describe('readers', () => {
      it('reads key metadata through getLedgerEntries', async () => {
         await expect(
            readKeyMetadataFromContract(ref, { postJson: fixtureTransport })
         ).resolves.toEqual({
            name: 'Alice Keys',
            symbol: 'ALICE',
            description: 'Building on Stellar',
            imageCid: views.get_key_metadata.image_cid,
         });
      });

      it('returns null metadata when the key was never initialised', async () => {
         await expect(
            readKeyMetadataFromContract(ref, {
               postJson: fixtureTransportWithout('md'),
            })
         ).resolves.toBeNull();
      });

      it('reads the auction configuration', async () => {
         await expect(
            readAuctionConfigFromContract(ref, { postJson: fixtureTransport })
         ).resolves.toEqual({
            auctionPrice: 250n,
            auctionSupply: 50,
            auctionSold: 13,
         });
      });

      it('tells "no auction" (null) apart from a failed read (undefined)', async () => {
         await expect(
            readAuctionConfigFromContract(ref, {
               postJson: fixtureTransportWithout('AuctionConfig'),
            })
         ).resolves.toBeNull();
         await expect(
            readAuctionConfigFromContract(ref, {
               postJson: async () => {
                  throw new Error('Soroban RPC HTTP 503');
               },
            })
         ).resolves.toBeUndefined();
      });

      it('reads staking state and derives the staker count', async () => {
         const transport = jest.fn(fixtureTransport);
         await expect(
            readStakingStateFromContract(ref, { postJson: transport })
         ).resolves.toEqual({
            poolBalance: BigInt(views.get_staking_rewards_pool),
            totalStaked: views.get_total_staked,
            // Holders the contract reports a staked balance above zero for.
            stakerCount: Object.values(views.get_staked_balance).filter(
               v => v > 0
            ).length,
         });
         // Pool, simple total and registry first, then one staked balance per holder.
         const requested = transport.mock.calls.map(
            ([, body]) =>
               (body as { params: { keys: string[] } }).params.keys.length
         );
         // The registry holds all three holders, including one who never staked.
         expect(requested).toEqual([3, 3]);
      });

      it('reports zero stakers when the key has no holders yet', async () => {
         await expect(
            readStakingStateFromContract(ref, {
               postJson: fixtureTransportWithout('HolderRegistry'),
            })
         ).resolves.toEqual(expect.objectContaining({ stakerCount: 0 }));
      });

      it('keeps pool values but drops the staker count when balances fail', async () => {
         let call = 0;
         const transport = jest.fn(async (url: string, body: unknown) => {
            call += 1;
            if (call > 1) throw new Error('Soroban RPC HTTP 503');
            return fixtureTransport(url, body);
         });
         await expect(
            readStakingStateFromContract(ref, { postJson: transport })
         ).resolves.toEqual({
            poolBalance: 26n,
            totalStaked: 8,
            stakerCount: null,
         });
      });

      it('returns null staking state when RPC fails', async () => {
         await expect(
            readStakingStateFromContract(ref, {
               postJson: async () => ({
                  error: { code: -32603, message: 'internal' },
               }),
            })
         ).resolves.toBeNull();
      });
   });

   describe('resolveCreatorKeyChainRef', () => {
      const shared = envConfig.CREATOR_KEYS_CONTRACT_ID;
      afterEach(() => {
         (
            envConfig as { CREATOR_KEYS_CONTRACT_ID?: string }
         ).CREATOR_KEYS_CONTRACT_ID = shared;
      });

      it("uses the key's registered contract and the creator wallet", async () => {
         findFirst.mockResolvedValue({
            keyAddress: fixture.contractId,
            creatorWallet: stakedSimple,
         });
         await expect(
            resolveCreatorKeyChainRef('key-1', fixture.creator)
         ).resolves.toEqual(ref);
         expect(findFirst).toHaveBeenCalledWith(
            expect.objectContaining({
               where: { OR: [{ id: 'key-1' }, { keyAddress: 'key-1' }] },
            })
         );
      });

      it('falls back to the shared creator-keys contract', async () => {
         (
            envConfig as { CREATOR_KEYS_CONTRACT_ID?: string }
         ).CREATOR_KEYS_CONTRACT_ID = fixture.contractId;
         await expect(
            resolveCreatorKeyChainRef('key-1', fixture.creator)
         ).resolves.toEqual(ref);
      });

      it('uses the registered creator wallet when the profile has none', async () => {
         findFirst.mockResolvedValue({
            keyAddress: fixture.contractId,
            creatorWallet: fixture.creator,
         });
         await expect(
            resolveCreatorKeyChainRef('key-1', null)
         ).resolves.toEqual(ref);
      });

      it('returns null when no contract is configured', async () => {
         (
            envConfig as { CREATOR_KEYS_CONTRACT_ID?: string }
         ).CREATOR_KEYS_CONTRACT_ID = undefined;
         await expect(
            resolveCreatorKeyChainRef('key-1', fixture.creator)
         ).resolves.toBeNull();
      });

      it('returns null when the creator address is unknown or invalid', async () => {
         (
            envConfig as { CREATOR_KEYS_CONTRACT_ID?: string }
         ).CREATOR_KEYS_CONTRACT_ID = fixture.contractId;
         await expect(
            resolveCreatorKeyChainRef('key-1', null)
         ).resolves.toBeNull();
         await expect(
            resolveCreatorKeyChainRef('key-1', 'user-123')
         ).resolves.toBeNull();
      });

      it('ignores a registered key address that is not a contract', async () => {
         findFirst.mockResolvedValue({
            keyAddress: fixture.creator,
            creatorWallet: fixture.creator,
         });
         (
            envConfig as { CREATOR_KEYS_CONTRACT_ID?: string }
         ).CREATOR_KEYS_CONTRACT_ID = undefined;
         await expect(
            resolveCreatorKeyChainRef('key-1', fixture.creator)
         ).resolves.toBeNull();
      });

      it('survives a failing registered key lookup', async () => {
         findFirst.mockRejectedValue(new Error('db down'));
         (
            envConfig as { CREATOR_KEYS_CONTRACT_ID?: string }
         ).CREATOR_KEYS_CONTRACT_ID = fixture.contractId;
         await expect(
            resolveCreatorKeyChainRef('key-1', fixture.creator)
         ).resolves.toEqual(ref);
      });
   });
});
