import { StrKey } from '@stellar/stellar-base';
import { prisma } from '../../utils/prisma.utils';
import { moveToDLQ } from '../../utils/indexer-dlq.utils';
import { cacheInvalidate } from '../../utils/redis.utils';
import {
   processDelegationRevokedEvents,
   processDelegationSetEvents,
   processVotingDelegationEvents,
} from './governance-delegation-indexer.service';

jest.mock('../../utils/prisma.utils', () => {
   const tx = {
      $executeRaw: jest.fn().mockResolvedValue(1),
      voteDelegation: { findUnique: jest.fn(), upsert: jest.fn() },
      voteDelegationHistory: { findUnique: jest.fn(), create: jest.fn() },
      activity: { create: jest.fn().mockResolvedValue({}) },
   };
   return {
      prisma: {
         ...tx,
         $transaction: jest.fn(async (callback: (db: typeof tx) => unknown) =>
            callback(tx)
         ),
      },
   };
});
jest.mock('../../utils/redis.utils', () => ({
   cacheGetJson: jest.fn().mockResolvedValue(null),
   cacheSetJson: jest.fn().mockResolvedValue(undefined),
   cacheInvalidate: jest.fn().mockResolvedValue(undefined),
}));
jest.mock('../../utils/indexer-dlq.utils', () => ({
   moveToDLQ: jest.fn().mockResolvedValue(undefined),
}));
jest.mock('../whitelist/whitelist.service', () => ({
   resolveCreatorId: jest.fn().mockResolvedValue('key-1'),
}));

const delegator = StrKey.encodeEd25519PublicKey(Buffer.alloc(32, 41));
const delegatee = StrKey.encodeEd25519PublicKey(Buffer.alloc(32, 42));
const otherDelegatee = StrKey.encodeEd25519PublicKey(Buffer.alloc(32, 43));

interface EventOptions {
   eventType?: string;
   txHash?: string;
   eventIndex?: number;
   transactionIndex?: number | null;
   delegateeWallet?: string;
}

function event(ledger: number, options: EventOptions = {}) {
   return {
      keyId: 'key-1',
      delegatorWallet: delegator,
      delegateeWallet: options.delegateeWallet ?? delegatee,
      ledger,
      txHash: options.txHash ?? `tx-${ledger}`,
      eventIndex: options.eventIndex ?? 0,
      transactionIndex:
         options.transactionIndex === undefined ? 0 : options.transactionIndex,
      eventType: options.eventType ?? 'DELEGATION_SET',
      occurredAt: '2026-11-21T00:00:00Z',
   };
}

let state: Record<string, unknown> | null;
let receipts: Set<string>;
const current = prisma.voteDelegation as unknown as {
   findUnique: jest.Mock;
   upsert: jest.Mock;
};
const history = prisma.voteDelegationHistory as unknown as {
   findUnique: jest.Mock;
   create: jest.Mock;
};
const activity = prisma.activity as unknown as { create: jest.Mock };

describe('governance delegation indexer', () => {
   beforeEach(() => {
      jest.clearAllMocks();
      state = null;
      receipts = new Set();
      current.findUnique.mockImplementation(async () => state);
      current.upsert.mockImplementation(async args => {
         state = { ...(state ? args.update : args.create) };
         return state;
      });
      history.findUnique.mockImplementation(async args => {
         const { txHash, eventIndex } = args.where.txHash_eventIndex;
         return receipts.has(`${txHash}:${eventIndex}`) ? { id: 'seen' } : null;
      });
      history.create.mockImplementation(async args => {
         receipts.add(`${args.data.txHash}:${args.data.eventIndex}`);
         return { id: 'receipt', ...args.data };
      });
   });

   it('creates the delegation row and invalidates the caches for a set event', async () => {
      await processVotingDelegationEvents([event(10)]);
      expect(state).toMatchObject({
         delegatorWallet: delegator,
         delegateeWallet: delegatee,
         keyId: 'key-1',
         isActive: true,
         ledger: 10,
      });
      expect(history.create).toHaveBeenCalledTimes(1);
      expect(activity.create).toHaveBeenCalledTimes(1);
      expect(cacheInvalidate).toHaveBeenCalled();
      const patterns = (cacheInvalidate as jest.Mock).mock.calls[0];
      expect(patterns.length).toBeGreaterThanOrEqual(3);
   });

   it('deactivates the delegation when a later revoke arrives', async () => {
      await processVotingDelegationEvents([event(10)]);
      await processVotingDelegationEvents([
         event(11, { eventType: 'DELEGATION_REVOKED' }),
      ]);
      expect(state).toMatchObject({ isActive: false, ledger: 11 });
      expect(activity.create.mock.calls[1][0].data.type).toBe(
         'GOVERNANCE_DELEGATION_REVOKED'
      );
      // The previous delegatee's caches are invalidated too.
      const calls = (cacheInvalidate as jest.Mock).mock.calls;
      const lastPatterns = calls[calls.length - 1];
      expect(lastPatterns.join(' ')).toContain(delegatee);
   });

   it('ignores a stale set event behind the revoked watermark', async () => {
      await processVotingDelegationEvents([
         event(20, { eventType: 'DELEGATION_REVOKED' }),
      ]);
      expect(state).toMatchObject({ isActive: false, ledger: 20 });
      await processVotingDelegationEvents([event(19)]);
      expect(state).toMatchObject({ isActive: false, ledger: 20 });
      expect(current.upsert).toHaveBeenCalledTimes(1);
      // The stale event is still recorded as a receipt, but changes no state.
      expect(history.create).toHaveBeenCalledTimes(2);
   });

   describe('ordering within and across ledgers', () => {
      it('orders events of one transaction by event index', async () => {
         await processVotingDelegationEvents([
            event(10, { txHash: 'same', eventIndex: 2 }),
         ]);
         await processVotingDelegationEvents([
            event(10, {
               txHash: 'same',
               eventIndex: 1,
               delegateeWallet: otherDelegatee,
            }),
         ]);
         expect(state).toMatchObject({
            delegateeWallet: delegatee,
            eventIndex: 2,
         });
         await processVotingDelegationEvents([
            event(10, {
               txHash: 'same',
               eventIndex: 3,
               delegateeWallet: otherDelegatee,
            }),
         ]);
         expect(state).toMatchObject({
            delegateeWallet: otherDelegatee,
            eventIndex: 3,
         });
      });

      it('orders distinct transactions of one ledger by transaction index', async () => {
         await processVotingDelegationEvents([
            event(10, { txHash: 'a', transactionIndex: 5 }),
         ]);
         await processVotingDelegationEvents([
            event(10, {
               txHash: 'b',
               transactionIndex: 4,
               delegateeWallet: otherDelegatee,
            }),
         ]);
         expect(state).toMatchObject({ delegateeWallet: delegatee });
         await processVotingDelegationEvents([
            event(10, {
               txHash: 'c',
               transactionIndex: 6,
               delegateeWallet: otherDelegatee,
            }),
         ]);
         expect(state).toMatchObject({ delegateeWallet: otherDelegatee });
      });

      it('treats a later arrival as newer when a transaction ordinal is missing', async () => {
         await processVotingDelegationEvents([
            event(10, { txHash: 'a', transactionIndex: null }),
         ]);
         await processVotingDelegationEvents([
            event(10, {
               txHash: 'b',
               transactionIndex: null,
               delegateeWallet: otherDelegatee,
            }),
         ]);
         expect(state).toMatchObject({ delegateeWallet: otherDelegatee });
      });

      it('prefers the higher ledger regardless of arrival order', async () => {
         await processVotingDelegationEvents([event(30)]);
         await processVotingDelegationEvents([
            event(29, { delegateeWallet: otherDelegatee }),
         ]);
         expect(state).toMatchObject({
            delegateeWallet: delegatee,
            ledger: 30,
         });
      });
   });

   it('does not double count a replayed event', async () => {
      await processVotingDelegationEvents([event(10)]);
      await processVotingDelegationEvents([event(10)]);
      expect(history.create).toHaveBeenCalledTimes(1);
      expect(activity.create).toHaveBeenCalledTimes(1);
      expect(current.upsert).toHaveBeenCalledTimes(1);
   });

   it('skips event types it does not own without touching storage or the DLQ', async () => {
      await processVotingDelegationEvents([
         event(10, { eventType: 'SOMETHING_ELSE' }),
      ]);
      expect(prisma.$transaction).not.toHaveBeenCalled();
      expect(moveToDLQ).not.toHaveBeenCalled();
      expect(state).toBeNull();
   });

   it.each([
      ['missing delegator', { delegatorWallet: undefined }],
      ['invalid delegatee address', { delegateeWallet: 'not-a-wallet' }],
      ['missing key id', { keyId: undefined }],
      ['missing transaction hash', { txHash: undefined }],
      ['negative ledger', { ledger: -1 }],
      ['invalid timestamp', { occurredAt: 'not a date' }],
   ])('routes a malformed event (%s) to the DLQ', async (_label, patch) => {
      const malformed = { ...event(10), ...patch };
      await processVotingDelegationEvents([malformed as never]);
      expect(moveToDLQ).toHaveBeenCalledTimes(1);
      expect((moveToDLQ as jest.Mock).mock.calls[0][0]).toMatchObject({
         jobType: 'GOVERNANCE_DELEGATION',
      });
      expect(prisma.$transaction).not.toHaveBeenCalled();
   });

   it('reads the delegatee only for set events', async () => {
      await processVotingDelegationEvents([
         event(10, {
            eventType: 'DELEGATION_REVOKED',
            delegateeWallet: 'ignored',
         }),
      ]);
      expect(state).toMatchObject({
         isActive: false,
         delegateeWallet: delegator,
      });
      expect(moveToDLQ).not.toHaveBeenCalled();
   });

   it('filters mixed batches in the set and revoked helpers', async () => {
      await processDelegationSetEvents([
         event(10),
         event(11, { eventType: 'DELEGATION_REVOKED' }),
      ]);
      expect(state).toMatchObject({ isActive: true });
      await processDelegationRevokedEvents([
         event(12),
         event(13, { eventType: 'DELEGATION_REVOKED' }),
      ]);
      expect(state).toMatchObject({ isActive: false, ledger: 13 });
   });

   it('propagates a database failure so the batch is not checkpointed', async () => {
      (prisma.$transaction as jest.Mock).mockRejectedValueOnce(
         new Error('db down')
      );
      await expect(processVotingDelegationEvents([event(10)])).rejects.toThrow(
         'db down'
      );
      expect(cacheInvalidate).not.toHaveBeenCalled();
   });
});
