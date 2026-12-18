import { StrKey, xdr } from '@stellar/stellar-base';
import { horizonGet } from '../../clients/horizon.client';
import { prisma } from '../../utils/prisma.utils';
import {
   getVestingSchedule,
   getWalletVestingSchedules,
} from './vesting.service';

jest.mock('../../utils/prisma.utils', () => ({
   prisma: {
      vestingSchedule: { findUnique: jest.fn(), findMany: jest.fn() },
      registeredKey: { findMany: jest.fn() },
   },
}));
jest.mock('../../utils/redis.utils', () => ({
   cacheGetJson: jest.fn().mockResolvedValue(null),
   cacheSetJson: jest.fn(),
}));
jest.mock('../../config', () => ({
   envConfig: {
      STELLAR_NETWORK: 'testnet',
      STELLAR_SOROBAN_RPC_URL: 'http://localhost',
      DB_QUERY_TIMEOUT_MS: 1000,
   },
}));
jest.mock('../../clients/horizon.client', () => ({ horizonGet: jest.fn() }));

const schedule = {
   id: 'vest-1',
   keyId: 'key-1',
   wallet: 'wallet-1',
   totalKeys: { toString: () => '100' },
   claimedKeys: { toString: () => '0' },
   startLedger: 10,
   endLedger: 20,
};
const findSchedule = jest.mocked(prisma.vestingSchedule.findUnique);

function readAt(ledger: number) {
   // Match the service's five-second ledger estimate with a deterministic clock.
   jest.setSystemTime(ledger * 5000);
   return getVestingSchedule(
      schedule.keyId,
      schedule.wallet,
      Date.now() / 5000
   );
}

describe('getVestingSchedule', () => {
   beforeEach(() => {
      jest.useFakeTimers();
      findSchedule
         .mockReset()
         .mockResolvedValue(
            schedule as unknown as Awaited<ReturnType<typeof findSchedule>>
         );
   });

   afterEach(() => jest.useRealTimers());

   it.each([
      [9, '0'],
      [10, '0'],
      [15, '50'],
      [20, '100'],
      [21, '100'],
   ])('returns exact vesting at ledger %i', async (ledger, expected) => {
      await expect(readAt(ledger)).resolves.toMatchObject({
         vestedAmount: expected,
         claimableAmount: expected,
         cliffLedger: 10,
      });
   });

   it.each([
      [12, '20', '0'],
      [13, '30', '0'],
      [15, '50', '20'],
      [20, '100', '70'],
   ])(
      'subtracts already claimed keys at ledger %i',
      async (ledger, vestedAmount, claimableAmount) => {
         findSchedule.mockResolvedValueOnce({
            ...schedule,
            claimedKeys: { toString: () => '30' },
         } as unknown as Awaited<ReturnType<typeof findSchedule>>);
         await expect(readAt(ledger)).resolves.toMatchObject({
            vestedAmount,
            claimableAmount,
         });
      }
   );

   it.each([
      ['0', 15, '0'],
      ['1', 19, '0'],
      ['1', 20, '1'],
      ['90071992547409930007', 15, '45035996273704965003'],
      ['90071992547409930007', 20, '90071992547409930007'],
   ])(
      'preserves integer precision for allocation %s at ledger %i',
      async (total, ledger, expected) => {
         findSchedule.mockResolvedValueOnce({
            ...schedule,
            totalKeys: { toString: () => total },
         } as unknown as Awaited<ReturnType<typeof findSchedule>>);
         await expect(readAt(ledger)).resolves.toMatchObject({
            vestedAmount: expected,
            claimableAmount: expected,
         });
      }
   );

   it.each([
      { endLedger: 9 },
      { totalKeys: { toString: () => '-1' } },
      { claimedKeys: { toString: () => '-1' } },
      { claimedKeys: { toString: () => '101' } },
   ])('rejects invalid schedule data %o', async invalidFields => {
      findSchedule.mockResolvedValueOnce({
         ...schedule,
         ...invalidFields,
      } as unknown as Awaited<ReturnType<typeof findSchedule>>);
      await expect(readAt(15)).rejects.toThrow('Invalid vesting schedule');
   });
});

describe('getWalletVestingSchedules', () => {
   afterEach(() => {
      jest.restoreAllMocks();
      jest.useRealTimers();
   });

   it.each([
      [119, 0, 1, 120],
      [120, 20, 0, 121],
   ])(
      'reports the cliff and next unlock at second %i',
      async (now, claimable, remaining, unlock) => {
         jest.useFakeTimers({ now: now * 1000 });
         const wallet = StrKey.encodeEd25519PublicKey(Buffer.alloc(32, 1));
         const keyAddress = StrKey.encodeContract(Buffer.alloc(32, 2));
         jest
            .mocked(prisma.vestingSchedule.findMany)
            .mockResolvedValueOnce([
               schedule as unknown as Awaited<ReturnType<typeof findSchedule>> &
                  object,
            ]);
         jest
            .mocked(prisma.registeredKey.findMany)
            .mockResolvedValueOnce([
               {
                  id: schedule.keyId,
                  keyAddress,
                  creatorWallet: wallet,
               } as Awaited<
                  ReturnType<typeof prisma.registeredKey.findMany>
               >[number],
            ]);
         jest
            .mocked(horizonGet)
            .mockResolvedValueOnce(Response.json({ sequence: '1' }));
         const fields = {
            total_allocation: 100,
            claimed_amount: 0,
            claimable_amount: claimable,
            cliff_timestamp: 120,
            start_timestamp: 100,
            duration_secs: 100,
         };
         const retval = xdr.ScVal.scvMap(
            Object.entries(fields).map(
               ([name, amount]) =>
                  new xdr.ScMapEntry({
                     key: xdr.ScVal.scvSymbol(name),
                     val: xdr.ScVal.scvU32(amount),
                  })
            )
         ).toXDR('base64');
         jest
            .spyOn(globalThis, 'fetch')
            .mockResolvedValueOnce(
               Response.json({ result: { results: [{ retval }] } })
            );

         await expect(getWalletVestingSchedules(wallet)).resolves.toMatchObject(
            [
               {
                  claimable_now: String(claimable),
                  cliff_seconds_remaining: remaining,
                  next_unlock: new Date(unlock * 1000).toISOString(),
               },
            ]
         );
      }
   );
});
