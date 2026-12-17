import { IndexerChainEvent } from '../../../../utils/indexer-event-processor.utils';
import { DomainEventHandler } from '../types';

function byEventTypes(types: readonly string[]) {
   const set = new Set(types);
   return (events: IndexerChainEvent[]) =>
      events.filter(event => set.has(event.eventType));
}

const SCHEDULED_TRANSFER_PATTERN =
   /^(transfer_scheduled|TransferScheduled|TRANSFER_SCHEDULED|transfer_claimed|TransferClaimed|TRANSFER_CLAIMED|transfer_cancelled|TransferCancelled|TRANSFER_CANCELLED)$/;

export const walletsOrdersHandlers: DomainEventHandler[] = [
   {
      id: 'guardians-set',
      domain: 'wallets',
      priority: 40,
      selectEvents: byEventTypes(['guardians_set', 'GUARDIANS_SET']),
      handle: async events => {
         const { handleGuardiansSet } =
            await import('../../../wallets/social-recovery.service');
         for (const event of events) {
            const data = event as any;
            if (
               typeof data.walletAddress !== 'string' ||
               !Array.isArray(data.guardians)
            ) {
               continue;
            }
            if (!Number.isInteger(Number(data.threshold))) continue;
            await handleGuardiansSet({
               walletAddress: data.walletAddress,
               guardians: data.guardians.map(String),
               threshold: Number(data.threshold),
               delayLedgers: Number.isFinite(Number(data.delayLedgers))
                  ? Number(data.delayLedgers)
                  : 0,
            });
         }
      },
   },
   {
      id: 'recovery-initiated',
      domain: 'wallets',
      priority: 50,
      selectEvents: byEventTypes(['recovery_initiated', 'RECOVERY_INITIATED']),
      handle: async events => {
         const { handleRecoveryInitiated } =
            await import('../../../wallets/social-recovery.service');
         for (const event of events) {
            const data = event as any;
            if (
               typeof data.requestId !== 'string' ||
               typeof data.walletAddress !== 'string'
            ) {
               continue;
            }
            if (
               typeof data.initiator !== 'string' ||
               typeof data.newOwner !== 'string'
            ) {
               continue;
            }
            if (
               !Number.isInteger(Number(data.initiatedLedger)) ||
               !Number.isInteger(Number(data.earliestExecute))
            ) {
               continue;
            }
            await handleRecoveryInitiated({
               requestId: data.requestId,
               walletAddress: data.walletAddress,
               initiator: data.initiator,
               newOwner: data.newOwner,
               initiatedLedger: Number(data.initiatedLedger),
               earliestExecute: Number(data.earliestExecute),
            });
         }
      },
   },
   {
      id: 'recovery-approved',
      domain: 'wallets',
      priority: 60,
      selectEvents: byEventTypes(['recovery_approved', 'RECOVERY_APPROVED']),
      handle: async events => {
         const { handleRecoveryApproved } =
            await import('../../../wallets/social-recovery.service');
         for (const event of events) {
            const data = event as any;
            if (
               typeof data.requestId !== 'string' ||
               typeof data.guardian !== 'string'
            ) {
               continue;
            }
            await handleRecoveryApproved({
               requestId: data.requestId,
               guardian: data.guardian,
            });
         }
      },
   },
   {
      id: 'recovery-cancelled',
      domain: 'wallets',
      priority: 70,
      selectEvents: byEventTypes(['recovery_cancelled', 'RECOVERY_CANCELLED']),
      handle: async events => {
         const { handleRecoveryCancelled } =
            await import('../../../wallets/social-recovery.service');
         for (const event of events) {
            const data = event as any;
            if (typeof data.requestId !== 'string') continue;
            await handleRecoveryCancelled({ requestId: data.requestId });
         }
      },
   },
   {
      id: 'recovery-executed',
      domain: 'wallets',
      priority: 80,
      selectEvents: byEventTypes(['recovery_executed', 'RECOVERY_EXECUTED']),
      handle: async events => {
         const { handleRecoveryExecuted } =
            await import('../../../wallets/social-recovery.service');
         for (const event of events) {
            const data = event as any;
            if (typeof data.requestId !== 'string') continue;
            await handleRecoveryExecuted({ requestId: data.requestId });
         }
      },
   },
   {
      id: 'escrow-order-created',
      domain: 'orders',
      priority: 90,
      selectEvents: byEventTypes(['order_created', 'ORDER_CREATED']),
      handle: async events => {
         const { handleOrderCreated } =
            await import('../../../orders/escrow-order.service');
         for (const event of events) {
            const data = event as any;
            if (
               typeof data.orderId !== 'string' ||
               typeof data.wallet !== 'string' ||
               typeof data.keyId !== 'string'
            ) {
               continue;
            }
            if (!Number.isInteger(Number(data.ledger))) continue;
            try {
               await handleOrderCreated({
                  orderId: data.orderId,
                  wallet: data.wallet,
                  keyId: data.keyId,
                  side: typeof data.side === 'string' ? data.side : 'buy',
                  lockedAmount: BigInt(data.lockedAmount ?? 0),
                  limitPrice: BigInt(data.limitPrice ?? 0),
                  expiryLedger: Number.isFinite(Number(data.expiryLedger))
                     ? Number(data.expiryLedger)
                     : undefined,
                  ledger: Number(data.ledger),
               });
            } catch {
               /* malformed event ignored */
            }
         }
      },
   },
   {
      id: 'escrow-order-filled',
      domain: 'orders',
      priority: 100,
      selectEvents: byEventTypes(['order_filled', 'ORDER_FILLED']),
      handle: async events => {
         const { handleOrderFilled } =
            await import('../../../orders/escrow-order.service');
         for (const event of events) {
            const data = event as any;
            if (
               typeof data.fillId !== 'string' ||
               typeof data.orderId !== 'string' ||
               typeof data.keeper !== 'string'
            ) {
               continue;
            }
            if (!Number.isInteger(Number(data.ledger))) continue;
            try {
               await handleOrderFilled({
                  fillId: data.fillId,
                  orderId: data.orderId,
                  keeper: data.keeper,
                  fillPrice: BigInt(data.fillPrice ?? 0),
                  fillAmount: BigInt(data.fillAmount ?? 0),
                  keeperReward: BigInt(data.keeperReward ?? 0),
                  ledger: Number(data.ledger),
               });
            } catch {
               /* malformed event ignored */
            }
         }
      },
   },
   {
      id: 'escrow-order-cancelled',
      domain: 'orders',
      priority: 110,
      selectEvents: byEventTypes(['order_cancelled', 'ORDER_CANCELLED']),
      handle: async events => {
         const { handleOrderCancelled } =
            await import('../../../orders/escrow-order.service');
         for (const event of events) {
            const data = event as any;
            if (typeof data.orderId !== 'string') continue;
            await handleOrderCancelled({ orderId: data.orderId });
         }
      },
   },
   {
      id: 'escrow-order-expired',
      domain: 'orders',
      priority: 120,
      selectEvents: byEventTypes([
         'order_expired',
         'ORDER_EXPIRED',
         'order_expiry_reclaim',
         'ORDER_EXPIRY_RECLAIM',
      ]),
      handle: async events => {
         const { handleOrderExpiryReclaim } =
            await import('../../../orders/escrow-order.service');
         for (const event of events) {
            const data = event as any;
            if (typeof data.orderId !== 'string') continue;
            await handleOrderExpiryReclaim({ orderId: data.orderId });
         }
      },
   },
   {
      id: 'scheduled-transfer',
      domain: 'wallets',
      priority: 570,
      selectEvents: events =>
         events.filter(event =>
            SCHEDULED_TRANSFER_PATTERN.test(event.eventType)
         ),
      handle: async events => {
         const { processScheduledTransferEvents } =
            await import('../../scheduled-transfer-indexer.service');
         await processScheduledTransferEvents(events);
      },
   },
];
