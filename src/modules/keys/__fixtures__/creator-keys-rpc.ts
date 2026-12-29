// src/modules/keys/__fixtures__/creator-keys-rpc.ts
//
// Test helper. Replays the recorded creator-keys ledger entries as a Soroban
// RPC server would: `getLedgerEntries` returns the entries whose `LedgerKey`
// matches a requested key byte for byte, and leaves the rest out.

import { readFileSync } from 'fs';
import { join } from 'path';

export interface RecordedLedgerEntry {
   storageKey: string;
   key: string;
   xdr: string;
   lastModifiedLedgerSeq: number;
   liveUntilLedgerSeq?: number;
}

export interface CreatorKeysFixture {
   description: string;
   contractId: string;
   creator: string;
   holders: { stakedLocked: string; stakedSimple: string; notStaked: string };
   contractViews: {
      get_key_metadata: {
         name: string;
         symbol: string;
         description: string;
         image_cid: string;
      };
      get_auction_config: {
         auction_price: string;
         auction_supply: number;
         auction_sold: number;
      };
      get_staking_rewards_pool: string;
      get_total_staked: number;
      get_staked_balance: {
         stakedLocked: number;
         stakedSimple: number;
         notStaked: number;
      };
   };
   latestLedger: number;
   entries: RecordedLedgerEntry[];
}

export const creatorKeysFixture: CreatorKeysFixture = JSON.parse(
   readFileSync(join(__dirname, 'creator-keys-ledger-entries.json'), 'utf8')
);

interface JsonRpcRequest {
   id?: string | number;
   method?: string;
   params?: { keys?: string[] };
}

export function fixtureEntry(
   storageKey: string,
   index = 0
): RecordedLedgerEntry {
   const entry = creatorKeysFixture.entries.filter(
      e => e.storageKey === storageKey
   )[index];
   if (!entry) throw new Error(`No recorded ${storageKey} entry #${index}`);
   return entry;
}

/** Answers one JSON-RPC request from the recorded entries. */
export function answerFromFixture(body: unknown): unknown {
   const request = body as JsonRpcRequest;
   if (request.method !== 'getLedgerEntries') {
      return {
         jsonrpc: '2.0',
         id: request.id,
         error: {
            code: -32601,
            message: `method not found: ${request.method}`,
         },
      };
   }
   const requested = new Set(request.params?.keys ?? []);
   const entries = creatorKeysFixture.entries
      .filter(entry => requested.has(entry.key))
      .map(({ storageKey: _storageKey, ...entry }) => entry);
   return {
      jsonrpc: '2.0',
      id: request.id,
      result: { entries, latestLedger: creatorKeysFixture.latestLedger },
   };
}

/** `SorobanPostJson` transport backed by the recorded entries. */
export async function fixtureTransport(
   _url: string,
   body: unknown
): Promise<unknown> {
   return answerFromFixture(body);
}

/** `fetch` replacement backed by the recorded entries. */
export async function fixtureFetch(
   _input: unknown,
   init?: { body?: unknown }
): Promise<Response> {
   const body = JSON.parse(String(init?.body ?? '{}'));
   return new Response(JSON.stringify(answerFromFixture(body)), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
   });
}
