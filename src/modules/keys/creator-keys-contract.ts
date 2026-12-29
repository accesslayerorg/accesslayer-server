// src/modules/keys/creator-keys-contract.ts
//
// Reads per-key state from the creator-keys contract's persistent storage
// (#1468). Storage keys and value layouts match accesslayer-contracts,
// creator-keys/src/lib.rs:
//
// | Read            | Storage key                            | Value                      |
// | --------------- | -------------------------------------- | -------------------------- |
// | metadata        | `(Symbol("md"), creator)`              | `KeyMetadata` struct       |
// | auction         | `DataKey::AuctionConfig(creator)`      | `AuctionConfig` struct     |
// | staking pool    | `DataKey::StakingRewardsPool(creator)` | `StakingRewardsState`      |
// | simple staking  | `DataKey::TotalStaked(creator)`        | `u32`                      |
// | holders         | `DataKey::HolderRegistry(creator)`     | `Vec<Address>`             |
// | staked balance  | `DataKey::StakedBalance(creator, h)`   | `u32`                      |
//
// The contract does not store a staker count, so it is derived the way the
// contract's own distribution code does: holders in the registry whose
// staked balance is above zero.

import { StrKey, xdr } from '@stellar/stellar-base';
import { envConfig } from '../../config';
import { prisma } from '../../utils/prisma.utils';
import { logger } from '../../utils/logger.utils';
import {
   addressScVal,
   contractEnumKey,
   readAddressList,
   readBigInt,
   readContractStorage,
   readStructFields,
   readText,
   readU32,
   type ContractStorageReadOptions,
} from '../../utils/contract-storage.utils';

const U32_MAX = 0xffff_ffff;

/** Contract and creator address that a key's on-chain state is stored under. */
export interface CreatorKeyChainRef {
   contractId: string;
   creatorAddress: string;
}

export interface OnChainKeyMetadata {
   name: string;
   symbol: string;
   description: string;
   imageCid: string;
}

export interface OnChainAuctionConfig {
   /** Fixed auction price per key, in stroops. */
   auctionPrice: bigint;
   auctionSupply: number;
   auctionSold: number;
}

export interface OnChainStakingRewardsState {
   pool: bigint;
   totalStaked: number;
   totalWeight: bigint;
}

export interface OnChainStakingState {
   /** Staking rewards pool balance, in stroops. */
   poolBalance: bigint;
   /** Keys staked through both staking flows, as `get_total_staked` reports. */
   totalStaked: number;
   /** Holders with a staked balance above zero, or null when it could not be read. */
   stakerCount: number | null;
}

// ── Storage keys ─────────────────────────────────────────────────────────────

export const creatorKeysStorageKeys = {
   /** `read_creator_metadata` stores metadata under a raw tuple key. */
   metadata: (creator: string): xdr.ScVal =>
      xdr.ScVal.scvVec([xdr.ScVal.scvSymbol('md'), addressScVal(creator)]),
   auctionConfig: (creator: string): xdr.ScVal =>
      contractEnumKey('AuctionConfig', addressScVal(creator)),
   stakingRewardsPool: (creator: string): xdr.ScVal =>
      contractEnumKey('StakingRewardsPool', addressScVal(creator)),
   totalStaked: (creator: string): xdr.ScVal =>
      contractEnumKey('TotalStaked', addressScVal(creator)),
   holderRegistry: (creator: string): xdr.ScVal =>
      contractEnumKey('HolderRegistry', addressScVal(creator)),
   stakedBalance: (creator: string, holder: string): xdr.ScVal =>
      contractEnumKey(
         'StakedBalance',
         addressScVal(creator),
         addressScVal(holder)
      ),
};

// ── Decoders ─────────────────────────────────────────────────────────────────

/** Decodes a `KeyMetadata` struct. Null unless name and symbol are present. */
export function decodeKeyMetadata(
   value: xdr.ScVal | null | undefined
): OnChainKeyMetadata | null {
   const fields = readStructFields(value);
   if (!fields) return null;
   const name = readText(fields.get('name'));
   const symbol = readText(fields.get('symbol'));
   if (!name || !symbol) return null;
   return {
      name,
      symbol,
      description: readText(fields.get('description')) ?? '',
      imageCid: readText(fields.get('image_cid')) ?? '',
   };
}

/** Decodes an `AuctionConfig` struct. */
export function decodeAuctionConfig(
   value: xdr.ScVal | null | undefined
): OnChainAuctionConfig | null {
   const fields = readStructFields(value);
   if (!fields) return null;
   const auctionPrice = readBigInt(fields.get('auction_price'));
   const auctionSupply = readU32(fields.get('auction_supply'));
   const auctionSold = readU32(fields.get('auction_sold'));
   if (
      auctionPrice === null ||
      auctionSupply === null ||
      auctionSold === null
   ) {
      return null;
   }
   return { auctionPrice, auctionSupply, auctionSold };
}

/**
 * Decodes a `StakingRewardsState`. Missing fields read as zero, as in the
 * contract's `read_staking_rewards_state`, which accepts maps written by
 * older releases.
 */
export function decodeStakingRewardsState(
   value: xdr.ScVal | null | undefined
): OnChainStakingRewardsState | null {
   const fields = readStructFields(value);
   if (!fields) return null;
   return {
      pool: readBigInt(fields.get('pool')) ?? 0n,
      totalStaked: readU32(fields.get('total_staked')) ?? 0,
      totalWeight: readBigInt(fields.get('total_weight')) ?? 0n,
   };
}

// ── Key resolution ───────────────────────────────────────────────────────────

function isContractId(value: string | null | undefined): value is string {
   return typeof value === 'string' && StrKey.isValidContract(value);
}

function isStellarAddress(value: string | null | undefined): value is string {
   return (
      typeof value === 'string' &&
      (StrKey.isValidEd25519PublicKey(value) || StrKey.isValidContract(value))
   );
}

/**
 * Resolves which contract holds a key's state and which creator address it
 * is stored under. A key's own registered contract wins over the shared
 * `CREATOR_KEYS_CONTRACT_ID` deployment. Returns null when either part is
 * unknown, so callers fall back to database state without an RPC call.
 */
export async function resolveCreatorKeyChainRef(
   keyId: string,
   creatorWallet: string | null | undefined
): Promise<CreatorKeyChainRef | null> {
   let registered: { keyAddress: string; creatorWallet: string } | null = null;
   try {
      registered = await prisma.registeredKey.findFirst({
         where: { OR: [{ id: keyId }, { keyAddress: keyId }] },
         select: { keyAddress: true, creatorWallet: true },
      });
   } catch (error) {
      logger.debug(
         { keyId, error: (error as Error).message },
         'Registered key lookup failed; using the shared creator-keys contract'
      );
   }

   const contractId = isContractId(registered?.keyAddress)
      ? registered.keyAddress
      : envConfig.CREATOR_KEYS_CONTRACT_ID;
   const creatorAddress = isStellarAddress(creatorWallet)
      ? creatorWallet
      : registered?.creatorWallet;

   if (!isContractId(contractId) || !isStellarAddress(creatorAddress)) {
      return null;
   }
   return { contractId, creatorAddress };
}

// ── Readers ──────────────────────────────────────────────────────────────────

/** Reads key metadata. Null when RPC fails or the key has no metadata. */
export async function readKeyMetadataFromContract(
   ref: CreatorKeyChainRef,
   options: ContractStorageReadOptions = {}
): Promise<OnChainKeyMetadata | null> {
   const values = await readContractStorage(
      ref.contractId,
      [{ key: creatorKeysStorageKeys.metadata(ref.creatorAddress) }],
      { operation: 'creatorKeys.readMetadata', ...options }
   );
   return values ? decodeKeyMetadata(values[0]) : null;
}

/**
 * Reads the pre-launch auction configuration. Resolves to `undefined` when
 * RPC fails, and to `null` when the contract has no auction for the key.
 */
export async function readAuctionConfigFromContract(
   ref: CreatorKeyChainRef,
   options: ContractStorageReadOptions = {}
): Promise<OnChainAuctionConfig | null | undefined> {
   const values = await readContractStorage(
      ref.contractId,
      [{ key: creatorKeysStorageKeys.auctionConfig(ref.creatorAddress) }],
      { operation: 'creatorKeys.readAuction', ...options }
   );
   if (!values) return undefined;
   if (values[0] === null) return null;
   // An entry that does not decode is a layout mismatch, not "no auction".
   return decodeAuctionConfig(values[0]) ?? undefined;
}

/** Reads staking pool state. Null when RPC fails. */
export async function readStakingStateFromContract(
   ref: CreatorKeyChainRef,
   options: ContractStorageReadOptions = {}
): Promise<OnChainStakingState | null> {
   const { contractId, creatorAddress } = ref;
   const values = await readContractStorage(
      contractId,
      [
         { key: creatorKeysStorageKeys.stakingRewardsPool(creatorAddress) },
         { key: creatorKeysStorageKeys.totalStaked(creatorAddress) },
         { key: creatorKeysStorageKeys.holderRegistry(creatorAddress) },
      ],
      { operation: 'creatorKeys.readStaking', ...options }
   );
   if (!values) return null;

   const [poolValue, totalStakedValue, registryValue] = values;
   const rewards = decodeStakingRewardsState(poolValue);
   const simpleTotal = readU32(totalStakedValue) ?? 0;
   // Same sum as the contract's `get_total_staked` (saturating u32 add).
   const totalStaked = Math.min(
      (rewards?.totalStaked ?? 0) + simpleTotal,
      U32_MAX
   );

   return {
      poolBalance: rewards?.pool ?? 0n,
      totalStaked,
      stakerCount: await countStakers(ref, registryValue, options),
   };
}

async function countStakers(
   { contractId, creatorAddress }: CreatorKeyChainRef,
   registryValue: xdr.ScVal | null,
   options: ContractStorageReadOptions
): Promise<number | null> {
   if (registryValue === null) return 0;
   const holders = readAddressList(registryValue);
   if (!holders) return null;

   const unique = [...new Set(holders)];
   if (unique.length === 0) return 0;

   const balances = await readContractStorage(
      contractId,
      unique.map(holder => ({
         key: creatorKeysStorageKeys.stakedBalance(creatorAddress, holder),
      })),
      { operation: 'creatorKeys.readStakedBalances', ...options }
   );
   if (!balances) return null;
   return balances.filter(value => (readU32(value) ?? 0) > 0).length;
}
