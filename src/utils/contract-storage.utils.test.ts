// src/utils/contract-storage.utils.test.ts
import { Address, xdr } from '@stellar/stellar-base';
import {
   MAX_LEDGER_KEYS_PER_REQUEST,
   addressScVal,
   buildContractDataLedgerKey,
   contractEnumKey,
   decodeContractDataValue,
   readAddressList,
   readBigInt,
   readContractStorage,
   readStructFields,
   readText,
   readU32,
} from './contract-storage.utils';
import { RpcTimeoutError } from './rpc-timeout.utils';

const CONTRACT_ID = 'CAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAD2KM';
const CREATOR = 'GD5TDLVWOTWFVRWLPQALU275MJQYKB6UOFRTI7GNA6QYZDVQGPEZEDWV';

function contractDataEntryXdr(key: xdr.ScVal, val: xdr.ScVal): string {
   return xdr.LedgerEntryData.contractData(
      new xdr.ContractDataEntry({
         ext: new xdr.ExtensionPoint(0),
         contract: new Address(CONTRACT_ID).toScAddress(),
         key,
         durability: xdr.ContractDataDurability.persistent(),
         val,
      })
   ).toXDR('base64');
}

/** Transport that stores each counter key's value as its index. */
function counterTransport() {
   const calls: string[][] = [];
   const transport = jest.fn(async (_url: string, body: unknown) => {
      const keys = (body as { params: { keys: string[] } }).params.keys;
      calls.push(keys);
      const entries = keys
         .map(ledgerKey => {
            const data = xdr.LedgerKey.fromXDR(
               ledgerKey,
               'base64'
            ).contractData();
            const index = data.key().vec()![1].u32();
            // Odd indexes have no entry, as for keys never written.
            if (index % 2 === 1) return null;
            return {
               key: ledgerKey,
               xdr: contractDataEntryXdr(data.key(), xdr.ScVal.scvU32(index)),
               lastModifiedLedgerSeq: 10,
            };
         })
         .filter(Boolean);
      return { jsonrpc: '2.0', id: '1', result: { entries, latestLedger: 11 } };
   });
   return { transport, calls };
}

const counterKey = (index: number) =>
   contractEnumKey('Counter', xdr.ScVal.scvU32(index));

describe('contract-storage.utils', () => {
   describe('key encoding', () => {
      it('encodes contracttype enum keys as [Symbol(variant), ...fields]', () => {
         const key = contractEnumKey('AuctionConfig', addressScVal(CREATOR));
         const items = key.vec()!;
         expect(items).toHaveLength(2);
         expect(items[0].sym().toString()).toBe('AuctionConfig');
         expect(Address.fromScAddress(items[1].address()).toString()).toBe(
            CREATOR
         );
      });

      it('builds a persistent contract data LedgerKey by default', () => {
         const ledgerKey = xdr.LedgerKey.fromXDR(
            buildContractDataLedgerKey(CONTRACT_ID, counterKey(1)),
            'base64'
         ).contractData();
         expect(Address.fromScAddress(ledgerKey.contract()).toString()).toBe(
            CONTRACT_ID
         );
         expect(ledgerKey.durability()).toEqual(
            xdr.ContractDataDurability.persistent()
         );
      });

      it('builds a temporary contract data LedgerKey when asked', () => {
         const ledgerKey = xdr.LedgerKey.fromXDR(
            buildContractDataLedgerKey(CONTRACT_ID, counterKey(1), 'temporary'),
            'base64'
         ).contractData();
         expect(ledgerKey.durability()).toEqual(
            xdr.ContractDataDurability.temporary()
         );
      });
   });

   describe('decodeContractDataValue', () => {
      it('decodes the LedgerEntryData that RPC returns', () => {
         const value = decodeContractDataValue(
            contractDataEntryXdr(counterKey(1), xdr.ScVal.scvU32(42))
         );
         expect(readU32(value)).toBe(42);
      });

      it('also accepts a full LedgerEntry', () => {
         const data = xdr.LedgerEntryData.fromXDR(
            contractDataEntryXdr(counterKey(1), xdr.ScVal.scvU32(7)),
            'base64'
         );
         const entry = new xdr.LedgerEntry({
            lastModifiedLedgerSeq: 1_234_567,
            data,
            ext: new xdr.LedgerEntryExt(0),
         });
         expect(readU32(decodeContractDataValue(entry.toXDR('base64')))).toBe(
            7
         );
      });

      it('returns null for malformed XDR', () => {
         expect(decodeContractDataValue('not-xdr')).toBeNull();
      });
   });

   describe('readContractStorage', () => {
      it('returns values in request order with null for missing entries', async () => {
         const { transport } = counterTransport();
         const values = await readContractStorage(
            CONTRACT_ID,
            [0, 1, 2, 3].map(i => ({ key: counterKey(i) })),
            { postJson: transport }
         );
         expect(values?.map(readU32)).toEqual([0, null, 2, null]);
      });

      it('splits large reads into requests of at most 200 keys', async () => {
         const { transport, calls } = counterTransport();
         const count = MAX_LEDGER_KEYS_PER_REQUEST * 2 + 5;
         const values = await readContractStorage(
            CONTRACT_ID,
            Array.from({ length: count }, (_, i) => ({ key: counterKey(i) })),
            { postJson: transport }
         );
         expect(calls.map(keys => keys.length)).toEqual([200, 200, 5]);
         expect(values).toHaveLength(count);
         expect(readU32(values![count - 1])).toBe(count - 1);
         expect(values![count - 2]).toBeNull();
      });

      it('makes no request for an empty key list', async () => {
         const { transport } = counterTransport();
         await expect(
            readContractStorage(CONTRACT_ID, [], { postJson: transport })
         ).resolves.toEqual([]);
         expect(transport).not.toHaveBeenCalled();
      });

      it('returns null when RPC answers with an error', async () => {
         const transport = jest.fn(async () => ({
            jsonrpc: '2.0',
            id: '1',
            error: { code: -32602, message: 'invalid params' },
         }));
         await expect(
            readContractStorage(CONTRACT_ID, [{ key: counterKey(0) }], {
               postJson: transport,
            })
         ).resolves.toBeNull();
      });

      it('returns null when the transport fails', async () => {
         const transport = jest.fn(async () => {
            throw new Error('fetch failed: ECONNREFUSED');
         });
         await expect(
            readContractStorage(CONTRACT_ID, [{ key: counterKey(0) }], {
               postJson: transport,
            })
         ).resolves.toBeNull();
      });

      it('returns null when any chunk fails, never a partial result', async () => {
         const { transport: ok } = counterTransport();
         let call = 0;
         const transport = jest.fn(async (url: string, body: unknown) => {
            call += 1;
            if (call === 2) throw new Error('Soroban RPC HTTP 503');
            return ok(url, body);
         });
         await expect(
            readContractStorage(
               CONTRACT_ID,
               Array.from({ length: 250 }, (_, i) => ({ key: counterKey(i) })),
               { postJson: transport }
            )
         ).resolves.toBeNull();
      });

      it('returns null when RPC does not answer within the timeout', async () => {
         const transport = jest.fn(() => new Promise<unknown>(() => undefined));
         const warn = jest.spyOn(require('./logger.utils').logger, 'warn');
         await expect(
            readContractStorage(CONTRACT_ID, [{ key: counterKey(0) }], {
               postJson: transport,
               timeoutMs: 20,
               operation: 'test.read',
            })
         ).resolves.toBeNull();
         expect(warn).toHaveBeenCalledWith(
            expect.objectContaining({
               operation: 'test.read',
               error: new RpcTimeoutError('test.read', 20).message,
            }),
            'Contract storage read failed'
         );
         warn.mockRestore();
      });

      it('returns null for an invalid contract id without calling RPC', async () => {
         const { transport } = counterTransport();
         await expect(
            readContractStorage('not-a-contract', [{ key: counterKey(0) }], {
               postJson: transport,
            })
         ).resolves.toBeNull();
         expect(transport).not.toHaveBeenCalled();
      });
   });

   describe('ScVal readers', () => {
      it('reads struct fields by symbol name', () => {
         const value = xdr.ScVal.scvMap([
            new xdr.ScMapEntry({
               key: xdr.ScVal.scvSymbol('auction_sold'),
               val: xdr.ScVal.scvU32(3),
            }),
         ]);
         expect(readU32(readStructFields(value)?.get('auction_sold'))).toBe(3);
         expect(readStructFields(xdr.ScVal.scvU32(1))).toBeNull();
      });

      it('reads i128 values beyond the safe integer range', () => {
         const big = (1n << 100n) + 7n;
         const value = xdr.ScVal.scvI128(
            new xdr.Int128Parts({
               hi: xdr.Int64.fromString((big >> 64n).toString()),
               lo: xdr.Uint64.fromString((big & ((1n << 64n) - 1n)).toString()),
            })
         );
         expect(readBigInt(value)).toBe(big);
         expect(readBigInt(xdr.ScVal.scvU32(5))).toBe(5n);
         expect(readBigInt(xdr.ScVal.scvString('5'))).toBeNull();
      });

      it('rejects values of the wrong type', () => {
         expect(
            readU32(xdr.ScVal.scvU64(xdr.Uint64.fromString('1')))
         ).toBeNull();
         expect(readText(xdr.ScVal.scvU32(1))).toBeNull();
         expect(
            readAddressList(xdr.ScVal.scvVec([xdr.ScVal.scvU32(1)]))
         ).toBeNull();
      });

      it('reads strings and address lists', () => {
         expect(readText(xdr.ScVal.scvString('Alice Keys'))).toBe('Alice Keys');
         expect(
            readAddressList(xdr.ScVal.scvVec([addressScVal(CREATOR)]))
         ).toEqual([CREATOR]);
      });
   });
});
