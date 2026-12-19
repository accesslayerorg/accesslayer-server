// src/utils/contract-storage.utils.ts
//
// Shared reader for Soroban contract storage. Builds `LedgerKey`s for
// contract data entries, fetches them with `getLedgerEntries` through the
// Soroban client (RPC pool, circuit breaker and request timeouts), and
// decodes the stored `ScVal`s.
//
// Reads never throw: when RPC is unreachable, errors or times out the reader
// resolves to `null`, so callers can fall back to database state.

import { Address, scValToBigInt, xdr } from '@stellar/stellar-base';
import {
   getLedgerEntries,
   type GetLedgerEntriesResult,
   type SorobanPostJson,
} from '../clients/soroban.client';
import { DEFAULT_RPC_TIMEOUT_MS, withRpcTimeout } from './rpc-timeout.utils';
import { logger } from './logger.utils';

/** Soroban RPC rejects `getLedgerEntries` requests with more than 200 keys. */
export const MAX_LEDGER_KEYS_PER_REQUEST = 200;

/** Upper bound on `getLedgerEntries` requests one read keeps in flight. */
const MAX_CONCURRENT_REQUESTS = 4;

export type ContractStorageDurability = 'persistent' | 'temporary';

export interface ContractStorageKey {
   /** The storage key exactly as the contract passes it to `storage().get`. */
   key: xdr.ScVal;
   /** Defaults to `persistent`. Instance storage is not read here. */
   durability?: ContractStorageDurability;
}

export interface ContractStorageReadOptions {
   /** Label used in logs and in timeout errors. */
   operation?: string;
   /** Per-request timeout. Defaults to `DEFAULT_RPC_TIMEOUT_MS`. */
   timeoutMs?: number;
   /** Transport override, used by tests to replay recorded RPC responses. */
   postJson?: SorobanPostJson;
}

/** Encodes a `#[contracttype]` enum variant key: `[Symbol(variant), ...fields]`. */
export function contractEnumKey(
   variant: string,
   ...fields: xdr.ScVal[]
): xdr.ScVal {
   return xdr.ScVal.scvVec([xdr.ScVal.scvSymbol(variant), ...fields]);
}

/** Encodes a `G...` account or `C...` contract strkey as an `ScVal` address. */
export function addressScVal(address: string): xdr.ScVal {
   return new Address(address).toScVal();
}

/** Builds the base64 `LedgerKey` of one contract data entry. */
export function buildContractDataLedgerKey(
   contractId: string,
   key: xdr.ScVal,
   durability: ContractStorageDurability = 'persistent'
): string {
   return xdr.LedgerKey.contractData(
      new xdr.LedgerKeyContractData({
         contract: new Address(contractId).toScAddress(),
         key,
         durability:
            durability === 'temporary'
               ? xdr.ContractDataDurability.temporary()
               : xdr.ContractDataDurability.persistent(),
      })
   ).toXDR('base64');
}

/**
 * Decodes the value of a contract data entry. RPC returns `LedgerEntryData`;
 * a full `LedgerEntry` is accepted too. Returns null for anything else.
 */
export function decodeContractDataValue(entryXdr: string): xdr.ScVal | null {
   let data: xdr.LedgerEntryData;
   try {
      data = xdr.LedgerEntryData.fromXDR(entryXdr, 'base64');
   } catch {
      try {
         data = xdr.LedgerEntry.fromXDR(entryXdr, 'base64').data();
      } catch {
         return null;
      }
   }
   if (data.switch() !== xdr.LedgerEntryType.contractData()) {
      return null;
   }
   return data.contractData().val();
}

/**
 * Reads contract storage entries with `getLedgerEntries`.
 *
 * Resolves to one value per requested key, in request order, with `null` for
 * keys that have no entry. Resolves to `null` when any request fails, so a
 * partial read is never mistaken for missing state.
 */
export async function readContractStorage(
   contractId: string,
   keys: ContractStorageKey[],
   options: ContractStorageReadOptions = {}
): Promise<Array<xdr.ScVal | null> | null> {
   if (keys.length === 0) {
      return [];
   }

   const operation = options.operation ?? 'getLedgerEntries';
   const timeoutMs = options.timeoutMs ?? DEFAULT_RPC_TIMEOUT_MS;

   let ledgerKeys: string[];
   try {
      ledgerKeys = keys.map(({ key, durability }) =>
         buildContractDataLedgerKey(contractId, key, durability)
      );
   } catch (error) {
      logger.warn(
         { operation, contractId, error: (error as Error).message },
         'Could not build contract storage ledger keys'
      );
      return null;
   }

   const chunks: string[][] = [];
   for (let i = 0; i < ledgerKeys.length; i += MAX_LEDGER_KEYS_PER_REQUEST) {
      chunks.push(ledgerKeys.slice(i, i + MAX_LEDGER_KEYS_PER_REQUEST));
   }

   const valuesByKey = new Map<string, xdr.ScVal | null>();
   try {
      for (let i = 0; i < chunks.length; i += MAX_CONCURRENT_REQUESTS) {
         const responses = await Promise.all(
            chunks
               .slice(i, i + MAX_CONCURRENT_REQUESTS)
               .map(chunk =>
                  withRpcTimeout(
                     operation,
                     () => getLedgerEntries(chunk, options.postJson),
                     timeoutMs
                  )
               )
         );
         for (const response of responses) {
            collectEntries(response, valuesByKey);
         }
      }
   } catch (error) {
      logger.warn(
         { operation, contractId, error: (error as Error).message },
         'Contract storage read failed'
      );
      return null;
   }

   return ledgerKeys.map(ledgerKey => valuesByKey.get(ledgerKey) ?? null);
}

function collectEntries(
   response: GetLedgerEntriesResult | null | undefined,
   into: Map<string, xdr.ScVal | null>
): void {
   for (const entry of response?.entries ?? []) {
      if (typeof entry?.key !== 'string' || typeof entry.xdr !== 'string') {
         continue;
      }
      into.set(entry.key, decodeContractDataValue(entry.xdr));
   }
}

// ── ScVal readers ────────────────────────────────────────────────────────────
// Each returns null when the value is missing or has an unexpected type, so a
// layout change in the contract degrades to the database fallback.

/** Reads a `#[contracttype]` struct, stored as a map keyed by field symbol. */
export function readStructFields(
   value: xdr.ScVal | null | undefined
): Map<string, xdr.ScVal> | null {
   if (!value || value.switch() !== xdr.ScValType.scvMap()) {
      return null;
   }
   const fields = new Map<string, xdr.ScVal>();
   for (const entry of value.map() ?? []) {
      const name = readText(entry.key());
      if (name !== null) {
         fields.set(name, entry.val());
      }
   }
   return fields;
}

/** Reads any Soroban integer type (u32 through i256) as a bigint. */
export function readBigInt(value: xdr.ScVal | null | undefined): bigint | null {
   if (!value) return null;
   const type = value.switch();
   if (type === xdr.ScValType.scvU32()) return BigInt(value.u32());
   if (type === xdr.ScValType.scvI32()) return BigInt(value.i32());
   if (
      type === xdr.ScValType.scvU64() ||
      type === xdr.ScValType.scvI64() ||
      type === xdr.ScValType.scvU128() ||
      type === xdr.ScValType.scvI128() ||
      type === xdr.ScValType.scvU256() ||
      type === xdr.ScValType.scvI256()
   ) {
      return scValToBigInt(value);
   }
   return null;
}

/** Reads a `u32`. */
export function readU32(value: xdr.ScVal | null | undefined): number | null {
   if (!value || value.switch() !== xdr.ScValType.scvU32()) {
      return null;
   }
   return value.u32();
}

/** Reads a Soroban `String` (or `Symbol`) as UTF-8 text. */
export function readText(value: xdr.ScVal | null | undefined): string | null {
   if (!value) return null;
   const type = value.switch();
   if (type === xdr.ScValType.scvString()) return toUtf8(value.str());
   if (type === xdr.ScValType.scvSymbol()) return toUtf8(value.sym());
   return null;
}

/** Reads an `Address` as its strkey. */
export function readAddress(
   value: xdr.ScVal | null | undefined
): string | null {
   if (!value || value.switch() !== xdr.ScValType.scvAddress()) {
      return null;
   }
   try {
      return Address.fromScAddress(value.address()).toString();
   } catch {
      return null;
   }
}

/** Reads a `Vec<Address>`. Returns null if any element is not an address. */
export function readAddressList(
   value: xdr.ScVal | null | undefined
): string[] | null {
   if (!value || value.switch() !== xdr.ScValType.scvVec()) {
      return null;
   }
   const addresses: string[] = [];
   for (const item of value.vec() ?? []) {
      const address = readAddress(item);
      if (address === null) return null;
      addresses.push(address);
   }
   return addresses;
}

function toUtf8(raw: string | Buffer): string {
   return typeof raw === 'string' ? raw : Buffer.from(raw).toString('utf8');
}
