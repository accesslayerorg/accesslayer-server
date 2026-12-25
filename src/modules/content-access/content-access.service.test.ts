import { Keypair, StrKey, xdr } from '@stellar/stellar-base';
import { prisma } from '../../utils/prisma.utils';
import {
   cacheGetJson,
   cacheInvalidate,
   cacheSetJson,
} from '../../utils/redis.utils';
import { resolveCreatorId } from '../whitelist/whitelist.service';
import {
   buildAddressViewXdr,
   buildCheckAccessViewXdr,
   decodeCheckAccessScVal,
   fetchOnChainContentAccess,
   getContentAccess,
   invalidateContentAccessCache,
   resolveContentAccessContractId,
   setContentAccessContractFetcher,
} from './content-access.service';

jest.mock('../../utils/prisma.utils', () => ({
   prisma: {
      registeredKey: { findFirst: jest.fn() },
      keyOwnership: { findUnique: jest.fn() },
   },
}));

jest.mock('../../utils/redis.utils', () => ({
   cacheGetJson: jest.fn(),
   cacheSetJson: jest.fn(),
   cacheInvalidate: jest.fn(),
}));

jest.mock('../../utils/logger.utils', () => ({
   logger: {
      debug: jest.fn(),
      info: jest.fn(),
      warn: jest.fn(),
      error: jest.fn(),
   },
}));

jest.mock('../whitelist/whitelist.service', () => ({
   resolveCreatorId: jest.fn(),
}));

jest.mock('../../config', () => ({
   envConfig: {
      STELLAR_NETWORK: 'testnet',
      STELLAR_SOROBAN_RPC_URL: 'https://rpc.example.test',
      DB_QUERY_TIMEOUT_MS: 2000,
   },
}));

const WALLET = Keypair.random().publicKey();
const CONTRACT_ID = StrKey.encodeContract(Buffer.alloc(32, 7));

const mockRegisteredKeyFindFirst = prisma.registeredKey.findFirst as jest.Mock;
const mockKeyOwnershipFindUnique = prisma.keyOwnership.findUnique as jest.Mock;
const mockCacheGetJson = cacheGetJson as jest.Mock;
const mockCacheSetJson = cacheSetJson as jest.Mock;
const mockCacheInvalidate = cacheInvalidate as jest.Mock;
const mockResolveCreatorId = resolveCreatorId as jest.Mock;

function mockRpcResponse(retvalXdr: string | null) {
   return Promise.resolve({
      ok: true,
      json: () =>
         Promise.resolve(
            retvalXdr === null
               ? { result: { results: [] } }
               : { result: { results: [{ retval: retvalXdr }] } }
         ),
   });
}

describe('content-access.service', () => {
   const originalFetch = global.fetch;

   beforeEach(() => {
      jest.clearAllMocks();
      setContentAccessContractFetcher(null);
      mockResolveCreatorId.mockResolvedValue('creator-1');
      mockCacheGetJson.mockResolvedValue(null);
      mockCacheSetJson.mockResolvedValue(undefined);
      mockCacheInvalidate.mockResolvedValue(undefined);
      mockRegisteredKeyFindFirst.mockResolvedValue({ keyAddress: CONTRACT_ID });
      mockKeyOwnershipFindUnique.mockResolvedValue({ balance: 0 });
      global.fetch = jest.fn();
   });

   afterAll(() => {
      setContentAccessContractFetcher(null);
      global.fetch = originalFetch;
   });

   describe('resolveContentAccessContractId', () => {
      it('returns direct Soroban contract ID without querying Prisma', async () => {
         const resolved = await resolveContentAccessContractId(CONTRACT_ID);
         expect(resolved).toBe(CONTRACT_ID);
         expect(mockRegisteredKeyFindFirst).not.toHaveBeenCalled();
      });

      it('resolves non-contract key IDs from RegisteredKey', async () => {
         const resolved = await resolveContentAccessContractId('creator-1');
         expect(resolved).toBe(CONTRACT_ID);
         expect(mockRegisteredKeyFindFirst).toHaveBeenCalledWith({
            where: {
               OR: [
                  { id: 'creator-1' },
                  { keyAddress: 'creator-1' },
                  { handle: 'creator-1' },
               ],
            },
            select: { keyAddress: true },
         });
      });

      it('returns null when key has no registered contract', async () => {
         mockRegisteredKeyFindFirst.mockResolvedValueOnce(null);
         await expect(
            resolveContentAccessContractId('unknown')
         ).resolves.toBeNull();
      });
   });

   describe('XDR builders', () => {
      it('builds unsigned view XDR envelopes for single-address and check_access views', () => {
         const addrXdr = buildAddressViewXdr(
            CONTRACT_ID,
            'get_key_balance',
            WALLET
         );
         const checkXdr = buildCheckAccessViewXdr(
            CONTRACT_ID,
            WALLET,
            CONTRACT_ID
         );

         expect(typeof addrXdr).toBe('string');
         expect(addrXdr.length).toBeGreaterThan(20);
         expect(typeof checkXdr).toBe('string');
         expect(checkXdr.length).toBeGreaterThan(20);
      });
   });

   describe('decodeCheckAccessScVal', () => {
      it('decodes boolean ScVal results', () => {
         expect(
            decodeCheckAccessScVal(xdr.ScVal.scvBool(true).toXDR('base64'))
         ).toEqual({
            is_allowed: true,
            gate_type: 'none',
            requirement: null,
         });
         expect(
            decodeCheckAccessScVal(xdr.ScVal.scvBool(false).toXDR('base64'))
         ).toEqual({
            is_allowed: false,
            gate_type: 'none',
            requirement: null,
         });
      });

      it('decodes vec [allowed, gate_type, min_keys] results', () => {
         const vec = xdr.ScVal.scvVec([
            xdr.ScVal.scvBool(false),
            xdr.ScVal.scvSymbol('threshold'),
            xdr.ScVal.scvU32(5),
         ]).toXDR('base64');

         expect(decodeCheckAccessScVal(vec)).toEqual({
            is_allowed: false,
            gate_type: 'THRESHOLD',
            requirement: { min_keys: 5 },
         });
      });

      it('decodes map results including min_keys and time-held requirement fields', () => {
         const scMap = xdr.ScVal.scvMap([
            new xdr.ScMapEntry({
               key: xdr.ScVal.scvSymbol('is_allowed'),
               val: xdr.ScVal.scvBool(false),
            }),
            new xdr.ScMapEntry({
               key: xdr.ScVal.scvSymbol('gate_type'),
               val: xdr.ScVal.scvSymbol('holder'),
            }),
            new xdr.ScMapEntry({
               key: xdr.ScVal.scvSymbol('requirement'),
               val: xdr.ScVal.scvMap([
                  new xdr.ScMapEntry({
                     key: xdr.ScVal.scvSymbol('min_keys'),
                     val: xdr.ScVal.scvU32(3),
                  }),
                  new xdr.ScMapEntry({
                     key: xdr.ScVal.scvSymbol('min_hold_seconds'),
                     val: xdr.ScVal.scvU64(xdr.Uint64.fromString('86400')),
                  }),
               ]),
            }),
         ]).toXDR('base64');

         expect(decodeCheckAccessScVal(scMap)).toEqual({
            is_allowed: false,
            gate_type: 'HOLDER',
            requirement: { min_keys: 3, min_hold_seconds: 86400 },
         });
      });

      it('returns null for corrupt base64 or unsupported ScVal types', () => {
         expect(decodeCheckAccessScVal('not-valid-xdr!!!')).toBeNull();
         expect(
            decodeCheckAccessScVal(xdr.ScVal.scvU32(7).toXDR('base64'))
         ).toBeNull();
      });
   });

   describe('fetchOnChainContentAccess', () => {
      it('returns custom fetcher result when provided', async () => {
         const fetcher = jest.fn().mockResolvedValue({
            is_allowed: true,
            gate_type: 'HOLDER',
            requirement: { min_keys: 1 },
         });
         setContentAccessContractFetcher(fetcher);

         const result = await fetchOnChainContentAccess(
            CONTRACT_ID,
            WALLET,
            CONTRACT_ID
         );
         expect(result).toEqual({
            is_allowed: true,
            gate_type: 'HOLDER',
            requirement: { min_keys: 1 },
         });
         expect(global.fetch).not.toHaveBeenCalled();
      });

      it('falls through to RPC when custom fetcher returns null and returns null on RPC error', async () => {
         setContentAccessContractFetcher(jest.fn().mockResolvedValue(null));
         (global.fetch as jest.Mock).mockResolvedValueOnce({
            ok: true,
            json: () => Promise.resolve({ error: { message: 'trapped' } }),
         });

         await expect(
            fetchOnChainContentAccess(CONTRACT_ID, WALLET, CONTRACT_ID)
         ).resolves.toBeNull();
      });
   });

   describe('getContentAccess', () => {
      it('allows holder and denies non-holder via contract check_access', async () => {
         setContentAccessContractFetcher(async (_c, wallet) => ({
            is_allowed: wallet === WALLET,
            gate_type: 'HOLDER',
            requirement: { min_keys: 1 },
         }));

         const otherWallet = Keypair.random().publicKey();
         await expect(getContentAccess('creator-1', WALLET)).resolves.toEqual({
            is_allowed: true,
            gate_type: 'HOLDER',
            requirement: { min_keys: 1 },
         });
         await expect(
            getContentAccess('creator-1', otherWallet)
         ).resolves.toEqual({
            is_allowed: false,
            gate_type: 'HOLDER',
            requirement: { min_keys: 1 },
         });
      });

      it('allows creator/admin bypass when contract check_access returns true', async () => {
         setContentAccessContractFetcher(async () => ({
            is_allowed: true,
            gate_type: 'THRESHOLD',
            requirement: { min_keys: 100, role: 'creator' },
         }));

         await expect(getContentAccess('creator-1', WALLET)).resolves.toEqual({
            is_allowed: true,
            gate_type: 'THRESHOLD',
            requirement: { min_keys: 100, role: 'creator' },
         });
      });

      it('enforces exact THRESHOLD balance boundary in off-chain fallback', async () => {
         // check_access is only sent when the key resolves to a Stellar address.
         mockResolveCreatorId.mockResolvedValue(CONTRACT_ID);
         const minHoldXdr = xdr.ScVal.scvU32(5).toXDR('base64');

         // Below threshold: 4 < 5 → denied
         (global.fetch as jest.Mock)
            .mockImplementationOnce(() => mockRpcResponse(null)) // check_access unavailable
            .mockImplementationOnce(() => mockRpcResponse(minHoldXdr)) // get_min_hold_for_access
            .mockImplementationOnce(() =>
               mockRpcResponse(xdr.ScVal.scvU32(4).toXDR('base64'))
            );

         await expect(getContentAccess('creator-1', WALLET)).resolves.toEqual({
            is_allowed: false,
            gate_type: 'THRESHOLD',
            requirement: { min_keys: 5 },
         });

         // Exact threshold: 5 === 5 → allowed
         (global.fetch as jest.Mock)
            .mockImplementationOnce(() => mockRpcResponse(null))
            .mockImplementationOnce(() => mockRpcResponse(minHoldXdr))
            .mockImplementationOnce(() =>
               mockRpcResponse(xdr.ScVal.scvU32(5).toXDR('base64'))
            );

         await expect(getContentAccess('creator-1', WALLET)).resolves.toEqual({
            is_allowed: true,
            gate_type: 'THRESHOLD',
            requirement: { min_keys: 5 },
         });
      });

      it('prefers live on-chain balance over stale indexed KeyOwnership balance', async () => {
         // check_access is only sent when the key resolves to a Stellar address.
         mockResolveCreatorId.mockResolvedValue(CONTRACT_ID);
         const minHoldXdr = xdr.ScVal.scvU32(10).toXDR('base64');
         mockKeyOwnershipFindUnique.mockResolvedValue({ balance: 99 }); // stale high DB balance

         (global.fetch as jest.Mock)
            .mockImplementationOnce(() => mockRpcResponse(null)) // check_access
            .mockImplementationOnce(() => mockRpcResponse(minHoldXdr))
            .mockImplementationOnce(() =>
               mockRpcResponse(xdr.ScVal.scvU32(2).toXDR('base64'))
            ); // live low on-chain balance

         const result = await getContentAccess('creator-1', WALLET);
         expect(result.is_allowed).toBe(false);
         expect(mockKeyOwnershipFindUnique).not.toHaveBeenCalled();
      });

      it('falls back to indexed KeyOwnership balance when get_key_balance RPC fails', async () => {
         // check_access is only sent when the key resolves to a Stellar address.
         mockResolveCreatorId.mockResolvedValue(CONTRACT_ID);
         const minHoldXdr = xdr.ScVal.scvU32(3).toXDR('base64');
         mockKeyOwnershipFindUnique.mockResolvedValueOnce({ balance: 3 });

         (global.fetch as jest.Mock)
            .mockImplementationOnce(() => mockRpcResponse(null))
            .mockImplementationOnce(() => mockRpcResponse(minHoldXdr))
            .mockRejectedValueOnce(new Error('rpc timeout'));

         await expect(getContentAccess('creator-1', WALLET)).resolves.toEqual({
            is_allowed: true,
            gate_type: 'THRESHOLD',
            requirement: { min_keys: 3 },
         });
         expect(mockKeyOwnershipFindUnique).toHaveBeenCalledTimes(1);
      });

      it('denies access when balance RPC fails and no indexed balance exists', async () => {
         // check_access is only sent when the key resolves to a Stellar address.
         mockResolveCreatorId.mockResolvedValue(CONTRACT_ID);
         const minHoldXdr = xdr.ScVal.scvU32(1).toXDR('base64');
         mockKeyOwnershipFindUnique.mockResolvedValueOnce(null);

         (global.fetch as jest.Mock)
            .mockImplementationOnce(() => mockRpcResponse(null))
            .mockImplementationOnce(() => mockRpcResponse(minHoldXdr))
            .mockRejectedValueOnce(new Error('rpc down'));

         await expect(getContentAccess('creator-1', WALLET)).resolves.toEqual({
            is_allowed: false,
            gate_type: 'THRESHOLD',
            requirement: { min_keys: 1 },
         });
      });

      it('returns cached entry without calling contract or DB and tolerates Redis failures', async () => {
         const cached = {
            is_allowed: false,
            gate_type: 'SUBSCRIBER',
            requirement: { plan: 'pro' },
         };
         mockCacheGetJson.mockResolvedValueOnce(cached);

         await expect(getContentAccess('creator-1', WALLET)).resolves.toEqual(
            cached
         );
         expect(mockRegisteredKeyFindFirst).not.toHaveBeenCalled();

         mockCacheGetJson.mockRejectedValueOnce(new Error('redis down'));
         mockCacheSetJson.mockRejectedValueOnce(new Error('redis down'));
         setContentAccessContractFetcher(async () => ({
            is_allowed: true,
            gate_type: 'none',
            requirement: null,
         }));

         await expect(getContentAccess('creator-1', WALLET)).resolves.toEqual({
            is_allowed: true,
            gate_type: 'none',
            requirement: null,
         });
      });

      it('invalidates cached content access entries by key pattern', async () => {
         await invalidateContentAccessCache('creator-1');
         expect(mockCacheInvalidate).toHaveBeenCalledWith(
            expect.stringContaining('creator-1')
         );
      });

      it('propagates Prisma errors when contract resolution fails', async () => {
         mockRegisteredKeyFindFirst.mockRejectedValueOnce(
            new Error('db unreachable')
         );
         await expect(getContentAccess('creator-1', WALLET)).rejects.toThrow(
            'db unreachable'
         );
      });
   });
});
