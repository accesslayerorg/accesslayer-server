import type { IndexerHandlerRegistry } from '../types';

const SCHEDULED_TRANSFER_EVENT_RE =
   /^(transfer_scheduled|TransferScheduled|TRANSFER_SCHEDULED|transfer_claimed|TransferClaimed|TRANSFER_CLAIMED|transfer_cancelled|TransferCancelled|TRANSFER_CANCELLED)$/;

export function registerWalletsHandlers(
   registry: IndexerHandlerRegistry
): void {
   registry.registerPredicate({
      id: 'wallets:guardians-set',
      domain: 'wallets',
      order: 40,
      eventTypes: ['guardians_set', 'GUARDIANS_SET'],
      matches: event =>
         ['guardians_set', 'GUARDIANS_SET'].includes(event.eventType),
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
   });

   registry.registerPredicate({
      id: 'wallets:recovery-initiated',
      domain: 'wallets',
      order: 50,
      eventTypes: ['recovery_initiated', 'RECOVERY_INITIATED'],
      matches: event =>
         ['recovery_initiated', 'RECOVERY_INITIATED'].includes(event.eventType),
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
   });

   registry.registerPredicate({
      id: 'wallets:recovery-approved',
      domain: 'wallets',
      order: 60,
      eventTypes: ['recovery_approved', 'RECOVERY_APPROVED'],
      matches: event =>
         ['recovery_approved', 'RECOVERY_APPROVED'].includes(event.eventType),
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
   });

   registry.registerPredicate({
      id: 'wallets:recovery-cancelled',
      domain: 'wallets',
      order: 70,
      eventTypes: ['recovery_cancelled', 'RECOVERY_CANCELLED'],
      matches: event =>
         ['recovery_cancelled', 'RECOVERY_CANCELLED'].includes(event.eventType),
      handle: async events => {
         const { handleRecoveryCancelled } =
            await import('../../../wallets/social-recovery.service');
         for (const event of events) {
            const data = event as any;
            if (typeof data.requestId !== 'string') continue;
            await handleRecoveryCancelled({ requestId: data.requestId });
         }
      },
   });

   registry.registerPredicate({
      id: 'wallets:recovery-executed',
      domain: 'wallets',
      order: 80,
      eventTypes: ['recovery_executed', 'RECOVERY_EXECUTED'],
      matches: event =>
         ['recovery_executed', 'RECOVERY_EXECUTED'].includes(event.eventType),
      handle: async events => {
         const { handleRecoveryExecuted } =
            await import('../../../wallets/social-recovery.service');
         for (const event of events) {
            const data = event as any;
            if (typeof data.requestId !== 'string') continue;
            await handleRecoveryExecuted({ requestId: data.requestId });
         }
      },
   });

   registry.registerPredicate({
      id: 'wallets:escrow-order-created',
      domain: 'wallets',
      order: 90,
      eventTypes: ['order_created', 'ORDER_CREATED'],
      matches: event =>
         ['order_created', 'ORDER_CREATED'].includes(event.eventType),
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
   });

   registry.registerPredicate({
      id: 'wallets:escrow-order-filled',
      domain: 'wallets',
      order: 100,
      eventTypes: ['order_filled', 'ORDER_FILLED'],
      matches: event =>
         ['order_filled', 'ORDER_FILLED'].includes(event.eventType),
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
   });

   registry.registerPredicate({
      id: 'wallets:escrow-order-cancelled',
      domain: 'wallets',
      order: 110,
      eventTypes: ['order_cancelled', 'ORDER_CANCELLED'],
      matches: event =>
         ['order_cancelled', 'ORDER_CANCELLED'].includes(event.eventType),
      handle: async events => {
         const { handleOrderCancelled } =
            await import('../../../orders/escrow-order.service');
         for (const event of events) {
            const data = event as any;
            if (typeof data.orderId !== 'string') continue;
            await handleOrderCancelled({ orderId: data.orderId });
         }
      },
   });

   registry.registerPredicate({
      id: 'wallets:escrow-order-expired',
      domain: 'wallets',
      order: 120,
      eventTypes: [
         'order_expired',
         'ORDER_EXPIRED',
         'order_expiry_reclaim',
         'ORDER_EXPIRY_RECLAIM',
      ],
      matches: event =>
         [
            'order_expired',
            'ORDER_EXPIRED',
            'order_expiry_reclaim',
            'ORDER_EXPIRY_RECLAIM',
         ].includes(event.eventType),
      handle: async events => {
         const { handleOrderExpiryReclaim } =
            await import('../../../orders/escrow-order.service');
         for (const event of events) {
            const data = event as any;
            if (typeof data.orderId !== 'string') continue;
            await handleOrderExpiryReclaim({ orderId: data.orderId });
         }
      },
   });

   registry.registerPredicate({
      id: 'wallets:whitelist',
      domain: 'wallets',
      order: 230,
      eventTypes: [
         'WalletWhitelisted',
         'WALLET_WHITELISTED',
         'WHITELIST_ADDED',
         'WalletRemovedFromWhitelist',
         'WALLET_REMOVED_FROM_WHITELIST',
         'WHITELIST_REMOVED',
      ],
      matches: event =>
         event.eventType === 'WalletWhitelisted' ||
         event.eventType === 'WALLET_WHITELISTED' ||
         event.eventType === 'WHITELIST_ADDED' ||
         event.eventType === 'WalletRemovedFromWhitelist' ||
         event.eventType === 'WALLET_REMOVED_FROM_WHITELIST' ||
         event.eventType === 'WHITELIST_REMOVED',
      handle: async events => {
         const { processWhitelistEvents } =
            await import('../../whitelist-indexer.service');
         await processWhitelistEvents(events);
      },
   });

   registry.register({
      id: 'wallets:balance-checkpoint',
      domain: 'wallets',
      order: 300,
      select: async events => {
         const { isBalanceChangeEvent } =
            await import('../../balance-checkpoint-indexer.service');
         return events.filter(isBalanceChangeEvent);
      },
      handle: async events => {
         const { processBalanceChangeEvents } =
            await import('../../balance-checkpoint-indexer.service');
         await processBalanceChangeEvents(events);
      },
   });

   registry.registerPredicate({
      id: 'wallets:scheduled-transfer',
      domain: 'wallets',
      order: 570,
      matches: event => SCHEDULED_TRANSFER_EVENT_RE.test(event.eventType),
      handle: async events => {
         const { processScheduledTransferEvents } =
            await import('../../scheduled-transfer-indexer.service');
         await processScheduledTransferEvents(events);
      },
   });

   registry.registerPredicate({
      id: 'wallets:airdrop',
      domain: 'wallets',
      order: 590,
      eventTypes: ['airdrop_claimed', 'AirdropClaimed', 'AIRDROP_CLAIMED'],
      matches: event =>
         ['airdrop_claimed', 'AirdropClaimed', 'AIRDROP_CLAIMED'].includes(
            event.eventType
         ),
      handle: async events => {
         const { processAirdropClaimEvents } =
            await import('../../airdrop-indexer.service');
         await processAirdropClaimEvents(events);
      },
   });
}
