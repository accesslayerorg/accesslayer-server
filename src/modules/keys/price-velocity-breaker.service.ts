// src/modules/keys/price-velocity-breaker.service.ts
// Off-chain price velocity circuit breaker for creator keys (#1195).
//
// After each indexed trade the key's price is compared with its price
// `windowSize` trades earlier:
//
//    velocity = (current_price - price_N_trades_ago) / price_N_trades_ago * 100
//
// When |velocity| exceeds the configured threshold (a spike or a crash), the
// key's trading is paused at once, a PriceVelocityBreakerTrip row is written,
// and a `circuit_breaker_triggered` event is emitted. Trading only resumes
// through PUT /keys/:keyId/circuit-breaker/reset, which needs an admin JWT and
// an Ed25519 signature from a wallet in ADMIN_MULTISIG_WALLETS.

import { EventEmitter } from 'events';
import { createHash } from 'crypto';
import { Keypair } from '@stellar/stellar-base';
import { envConfig } from '../../config';
import { logger } from '../../utils/logger.utils';
import { emitAuditEvent } from '../../utils/audit.utils';

export const CIRCUIT_BREAKER_TRIGGERED_EVENT = 'circuit_breaker_triggered';
export const CIRCUIT_BREAKER_RESET_EVENT = 'circuit_breaker_reset';

export const PRICE_VELOCITY_TRIP_STATUS = {
   TRIPPED: 'tripped',
   RESET: 'reset',
} as const;

/** Signatures older than this are rejected, matching requireStellarSignature. */
export const RESET_SIGNATURE_TOLERANCE_MS = 5 * 60 * 1000;
export const CIRCUIT_BREAKER_WEBHOOK_TIMEOUT_MS = 5_000;
export const ADMIN_PAUSE_ACTIONS = [
   'pause_creator_trading',
   'key_trading_paused',
   'TRADING_PAUSE_APPROVED',
] as const;
export const ADMIN_RESUME_ACTIONS = [
   'resume_creator_trading',
   'key_trading_resumed',
] as const;
export const ADMIN_PAUSE_AUDIT_LOG_ACTIONS = [
   'key_trading_paused',
   'TRADING_PAUSE_APPROVED',
] as const;
export const ADMIN_RESUME_AUDIT_LOG_ACTIONS = ['key_trading_resumed'] as const;

export interface PriceVelocityConfig {
   thresholdPct: number;
   windowSize: number;
}

export interface VelocityEvaluation {
   /** Signed percentage move; null when there are not enough trades yet. */
   velocityPct: number | null;
   thresholdPct: number;
   windowSize: number;
   currentPrice: string | null;
   referencePrice: string | null;
   triggered: boolean;
}

export interface CircuitBreakerTriggeredEvent {
   type: typeof CIRCUIT_BREAKER_TRIGGERED_EVENT;
   keyId: string;
   velocityPct: number;
   thresholdPct?: number;
   windowSize?: number;
   currentPrice?: string;
   referencePrice?: string;
   tradeTxHash?: string;
   tradeLedger?: number;
   triggeredAt: string;
   source?: 'velocity' | 'on_chain';
   txHash?: string;
   ledger?: number;
   eventIndex?: number;
}

export interface CircuitBreakerResetEvent {
   type: typeof CIRCUIT_BREAKER_RESET_EVENT;
   keyId: string;
   adminWallet: string;
   resetAt: string;
}

export interface KeyCircuitBreakerLogEntry {
   id: string;
   keyId: string;
   action: string;
   velocityPct: number | null;
   thresholdPct: number | null;
   actorWallet: string | null;
   metadata: unknown;
   createdAt: string;
}

export interface PriceVelocityBreakerStatus {
   keyId: string;
   status: 'active' | 'triggered';
   triggeredAt: string | null;
   velocityPct: number | null;
   thresholdPct: number;
   windowSize: number;
}

export interface OnChainBreakerState {
   active: boolean;
   triggeredAt: string | null;
   velocityPct: number | null;
   thresholdPct: number | null;
   latestTripId?: string | null;
}

export interface CircuitBreakerLiveStatus {
   keyId: string;
   status: 'active' | 'triggered';
   triggeredAt: string | null;
   velocityPct: number | null;
   thresholdPct: number | null;
   windowSize: number | null;
   tradingPaused: boolean;
   lastResetAt: string | null;
   source: 'velocity' | 'on_chain' | 'admin_pause' | 'paused' | null;
   velocity: PriceVelocityBreakerStatus;
}

const emitter = new EventEmitter();
emitter.setMaxListeners(50);

export async function runInTransaction<T>(
   db: any,
   fn: (tx: any) => Promise<T>,
   isolationLevel?: 'Serializable'
): Promise<T> {
   if (typeof db.$transaction === 'function') {
      return isolationLevel
         ? db.$transaction(fn, { isolationLevel })
         : db.$transaction(fn);
   }
   return fn(db);
}

export async function resolveCircuitBreakerKeyId(
   db: any,
   keyId: string
): Promise<{ id: string; tradingPaused?: boolean }> {
   const creator = await db.creatorProfile.findFirst({
      where: { OR: [{ id: keyId }, { handle: keyId }] },
      select: { id: true, tradingPaused: true },
   });
   if (!creator) throw new BreakerKeyNotFoundError(keyId);
   return creator;
}

export async function postCircuitBreakerWebhook(
   payload: CircuitBreakerTriggeredEvent
): Promise<void> {
   const url = envConfig.CIRCUIT_BREAKER_ALERT_WEBHOOK_URL;
   if (!url) return;
   try {
      const res = await fetch(url, {
         method: 'POST',
         headers: { 'Content-Type': 'application/json' },
         body: JSON.stringify(payload),
         signal: AbortSignal.timeout(CIRCUIT_BREAKER_WEBHOOK_TIMEOUT_MS),
      });
      if (!res.ok) {
         logger.warn(
            { status: res.status, keyId: payload.keyId },
            'Circuit breaker webhook responded with non-2xx status'
         );
      }
   } catch (error) {
      logger.error(
         { error, keyId: payload.keyId },
         'Failed to deliver circuit breaker webhook'
      );
   }
}

export async function logCircuitBreakerAction(
   db: any,
   data: {
      keyId: string;
      action: 'triggered' | 'reset';
      velocityPct?: number | null;
      thresholdPct?: number | null;
      actorWallet?: string | null;
      metadata?: Record<string, unknown>;
   }
): Promise<void> {
   await db.keyCircuitBreakerLog.create({
      data: {
         keyId: data.keyId,
         action: data.action,
         velocityPct:
            data.velocityPct === null || data.velocityPct === undefined
               ? null
               : data.velocityPct.toFixed(6),
         thresholdPct:
            data.thresholdPct === null || data.thresholdPct === undefined
               ? null
               : data.thresholdPct.toFixed(6),
         actorWallet: data.actorWallet ?? null,
         metadata: (data.metadata as any) ?? undefined,
      },
   });
}

/** Subscribe to `circuit_breaker_triggered`. Returns an unsubscribe function. */
export function onCircuitBreakerTriggered(
   handler: (event: CircuitBreakerTriggeredEvent) => void
): () => void {
   emitter.on(CIRCUIT_BREAKER_TRIGGERED_EVENT, handler);
   return () => emitter.off(CIRCUIT_BREAKER_TRIGGERED_EVENT, handler);
}

/** Subscribe to `circuit_breaker_reset`. Returns an unsubscribe function. */
export function onCircuitBreakerReset(
   handler: (event: CircuitBreakerResetEvent) => void
): () => void {
   emitter.on(CIRCUIT_BREAKER_RESET_EVENT, handler);
   return () => emitter.off(CIRCUIT_BREAKER_RESET_EVENT, handler);
}

function safeEmit(name: string, payload: unknown): void {
   try {
      emitter.emit(name, payload);
   } catch (error) {
      logger.error(
         { error, event: name },
         'Circuit breaker event listener threw'
      );
   }
}

export function getPriceVelocityConfig(): PriceVelocityConfig {
   return {
      thresholdPct: envConfig.KEY_PRICE_VELOCITY_THRESHOLD_PCT,
      windowSize: envConfig.KEY_PRICE_VELOCITY_WINDOW_SIZE,
   };
}

/**
 * Percentage move from `referencePrice` to `currentPrice`. Returns null when
 * either price is not a finite number or the reference is not positive, since
 * a move from zero has no meaningful percentage.
 */
export function computePriceVelocity(
   currentPrice: number,
   referencePrice: number
): number | null {
   if (!Number.isFinite(currentPrice) || !Number.isFinite(referencePrice)) {
      return null;
   }
   if (referencePrice <= 0) return null;
   return ((currentPrice - referencePrice) / referencePrice) * 100;
}

/**
 * Evaluate the breaker over a key's trade prices, newest first. The velocity
 * is measured against the price exactly `windowSize` trades earlier, so it
 * needs `windowSize + 1` prices; with fewer the breaker does not trip.
 * Triggers when |velocity| is strictly greater than the threshold.
 */
export function evaluatePriceVelocity(
   pricesNewestFirst: readonly string[],
   config: PriceVelocityConfig
): VelocityEvaluation {
   const { thresholdPct, windowSize } = config;
   const base: VelocityEvaluation = {
      velocityPct: null,
      thresholdPct,
      windowSize,
      currentPrice: pricesNewestFirst[0] ?? null,
      referencePrice: null,
      triggered: false,
   };
   if (pricesNewestFirst.length < windowSize + 1) return base;

   const currentPrice = pricesNewestFirst[0];
   const referencePrice = pricesNewestFirst[windowSize];
   const velocityPct = computePriceVelocity(
      Number(currentPrice),
      Number(referencePrice)
   );
   return {
      ...base,
      currentPrice,
      referencePrice,
      velocityPct,
      triggered: velocityPct !== null && Math.abs(velocityPct) > thresholdPct,
   };
}

/**
 * Run the breaker for a key after a trade was indexed. Pauses the key and
 * records the trip when the velocity exceeds the threshold. A key whose
 * breaker is already tripped is left alone, so a burst of trades produces
 * one trip, not one per trade.
 */
export async function checkPriceVelocityAfterTrade(
   db: any,
   trade: { creatorId: string; txHash: string; ledger: number },
   config: PriceVelocityConfig = getPriceVelocityConfig(),
   now: Date = new Date()
): Promise<VelocityEvaluation> {
   const trades: { price: string }[] = await db.trade.findMany({
      where: { creatorId: trade.creatorId },
      orderBy: [{ timestamp: 'desc' }, { ledger: 'desc' }, { id: 'desc' }],
      take: config.windowSize + 1,
      select: { price: true },
   });
   const evaluation = evaluatePriceVelocity(
      trades.map(t => t.price),
      config
   );
   if (!evaluation.triggered || evaluation.velocityPct === null) {
      return evaluation;
   }

   const event: CircuitBreakerTriggeredEvent = {
      type: CIRCUIT_BREAKER_TRIGGERED_EVENT,
      keyId: trade.creatorId,
      velocityPct: evaluation.velocityPct,
      thresholdPct: evaluation.thresholdPct,
      windowSize: evaluation.windowSize,
      currentPrice: evaluation.currentPrice!,
      referencePrice: evaluation.referencePrice!,
      tradeTxHash: trade.txHash,
      tradeLedger: trade.ledger,
      triggeredAt: now.toISOString(),
      source: 'velocity',
   };

   const created = await runInTransaction(db, async tx => {
      const open = await tx.priceVelocityBreakerTrip.findFirst({
         where: {
            keyId: trade.creatorId,
            status: PRICE_VELOCITY_TRIP_STATUS.TRIPPED,
         },
         select: { id: true },
      });
      if (open) return false;

      await tx.creatorProfile.update({
         where: { id: trade.creatorId },
         data: { tradingPaused: true },
      });
      await tx.priceVelocityBreakerTrip.create({
         data: {
            keyId: trade.creatorId,
            velocityPct: evaluation.velocityPct!.toFixed(6),
            thresholdPct: evaluation.thresholdPct.toFixed(6),
            windowSize: evaluation.windowSize,
            currentPrice: evaluation.currentPrice!,
            referencePrice: evaluation.referencePrice!,
            tradeTxHash: trade.txHash,
            tradeLedger: trade.ledger,
            status: PRICE_VELOCITY_TRIP_STATUS.TRIPPED,
            triggeredAt: now,
         },
      });
      await logCircuitBreakerAction(tx, {
         keyId: trade.creatorId,
         action: 'triggered',
         velocityPct: evaluation.velocityPct,
         thresholdPct: evaluation.thresholdPct,
         metadata: {
            source: 'velocity',
            windowSize: evaluation.windowSize,
            currentPrice: evaluation.currentPrice,
            referencePrice: evaluation.referencePrice,
            tradeTxHash: trade.txHash,
            tradeLedger: trade.ledger,
            triggeredAt: event.triggeredAt,
         },
      });
      return true;
   });
   if (!created) return evaluation;

   logger.warn(
      event,
      'Key price velocity circuit breaker triggered; trading paused'
   );
   safeEmit(CIRCUIT_BREAKER_TRIGGERED_EVENT, event);
   await emitAuditEvent({
      actor: 'system',
      action: CIRCUIT_BREAKER_TRIGGERED_EVENT,
      target: 'CreatorKey',
      targetId: trade.creatorId,
      metadata: { ...event },
   });
   await postCircuitBreakerWebhook(event);

   return evaluation;
}

export async function getPriceVelocityBreakerStatus(
   db: any,
   keyId: string
): Promise<PriceVelocityBreakerStatus> {
   // Canonicalize the key identifier after any signature verification has used
   // the raw path parameter, so id and handle resolve to the same live state.
   const creator = await resolveCircuitBreakerKeyId(db, keyId);

   const open = await db.priceVelocityBreakerTrip.findFirst({
      where: {
         keyId: creator.id,
         status: PRICE_VELOCITY_TRIP_STATUS.TRIPPED,
      },
      orderBy: { triggeredAt: 'desc' },
   });

   const config = getPriceVelocityConfig();
   return {
      keyId: creator.id,
      status: open ? 'triggered' : 'active',
      triggeredAt: open?.triggeredAt
         ? new Date(open.triggeredAt).toISOString()
         : null,
      velocityPct: open ? Number(open.velocityPct) : null,
      thresholdPct: open ? Number(open.thresholdPct) : config.thresholdPct,
      windowSize: open ? Number(open.windowSize) : config.windowSize,
   };
}

async function findLatestAdminPauseAction(
   db: any,
   keyId: string
): Promise<{ action: string; createdAt: Date } | null> {
   const [auditEvent, auditLog] = await Promise.all([
      db.auditEvent.findFirst({
         where: {
            targetId: keyId,
            action: {
               in: [...ADMIN_PAUSE_ACTIONS, ...ADMIN_RESUME_ACTIONS],
            },
         },
         orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
         select: { action: true, createdAt: true },
      }),
      db.auditLog.findFirst({
         where: {
            targetId: keyId,
            actionType: {
               in: [
                  ...ADMIN_PAUSE_AUDIT_LOG_ACTIONS,
                  ...ADMIN_RESUME_AUDIT_LOG_ACTIONS,
               ],
            },
         },
         orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
         select: { actionType: true, createdAt: true },
      }),
   ]);

   const candidates = [
      auditEvent
         ? { action: String(auditEvent.action), createdAt: new Date(auditEvent.createdAt) }
         : null,
      auditLog
         ? { action: String(auditLog.actionType), createdAt: new Date(auditLog.createdAt) }
         : null,
   ].filter(
      (entry): entry is { action: string; createdAt: Date } => entry !== null
   );
   candidates.sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
   const latest = candidates[0];
   if (!latest) return null;
   const isPause =
      (ADMIN_PAUSE_ACTIONS as readonly string[]).includes(latest.action) ||
      (ADMIN_PAUSE_AUDIT_LOG_ACTIONS as readonly string[]).includes(latest.action);
   return isPause ? latest : null;
}

export async function getCircuitBreakerLiveStatus(
   db: any,
   keyId: string,
   onChain?: OnChainBreakerState
): Promise<CircuitBreakerLiveStatus> {
   const creator = await resolveCircuitBreakerKeyId(db, keyId);
   const canonicalId = creator.id;
   const config = getPriceVelocityConfig();
   const tradingPaused = Boolean(creator.tradingPaused);
   const [open, lastReset, adminPause] = await Promise.all([
      db.priceVelocityBreakerTrip.findFirst({
         where: {
            keyId: canonicalId,
            status: PRICE_VELOCITY_TRIP_STATUS.TRIPPED,
         },
         orderBy: { triggeredAt: 'desc' },
      }),
      db.keyCircuitBreakerLog.findFirst({
         where: { keyId: canonicalId, action: 'reset' },
         orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
         select: { createdAt: true },
      }),
      findLatestAdminPauseAction(db, canonicalId),
   ]);

   const lastResetAt = lastReset
      ? new Date(lastReset.createdAt).toISOString()
      : null;
   const velocity: PriceVelocityBreakerStatus = {
      keyId: canonicalId,
      status: open ? 'triggered' : 'active',
      triggeredAt: open?.triggeredAt
         ? new Date(open.triggeredAt).toISOString()
         : null,
      velocityPct: open ? Number(open.velocityPct) : null,
      thresholdPct: open ? Number(open.thresholdPct) : config.thresholdPct,
      windowSize: open ? Number(open.windowSize) : config.windowSize,
   };
   const base = { tradingPaused, lastResetAt, velocity };
   const defaultThresholdPct = onChain?.thresholdPct ?? config.thresholdPct;

   if (open) {
      return {
         ...base,
         keyId: canonicalId,
         status: 'triggered',
         triggeredAt: velocity.triggeredAt,
         velocityPct: velocity.velocityPct,
         thresholdPct: velocity.thresholdPct,
         windowSize: velocity.windowSize,
         source: 'velocity',
      };
   }

   const onChainUnresolved =
      Boolean(onChain?.active) &&
      Boolean(onChain?.triggeredAt) &&
      (!lastResetAt ||
         new Date(onChain!.triggeredAt!).getTime() >
            new Date(lastResetAt).getTime());
   if (onChainUnresolved) {
      return {
         ...base,
         keyId: canonicalId,
         status: 'triggered',
         triggeredAt: onChain!.triggeredAt,
         velocityPct: onChain!.velocityPct,
         thresholdPct: onChain!.thresholdPct ?? defaultThresholdPct,
         windowSize: config.windowSize,
         source: 'on_chain',
      };
   }

   if (adminPause) {
      return {
         ...base,
         keyId: canonicalId,
         status: 'triggered',
         triggeredAt: adminPause.createdAt.toISOString(),
         velocityPct: null,
         thresholdPct: defaultThresholdPct,
         windowSize: config.windowSize,
         source: 'admin_pause',
      };
   }

   if (tradingPaused) {
      return {
         ...base,
         keyId: canonicalId,
         status: 'triggered',
         triggeredAt: null,
         velocityPct: null,
         thresholdPct: defaultThresholdPct,
         windowSize: config.windowSize,
         source: 'paused',
      };
   }

   return {
      ...base,
      keyId: canonicalId,
      status: 'active',
      triggeredAt: null,
      velocityPct: null,
      thresholdPct: defaultThresholdPct,
      windowSize: config.windowSize,
      source: null,
   };
}

export async function getKeyCircuitBreakerLog(
   db: any,
   keyId: string,
   limit = 50,
   offset = 0
): Promise<{ keyId: string; total: number; limit: number; offset: number; entries: KeyCircuitBreakerLogEntry[] }> {
   const creator = await resolveCircuitBreakerKeyId(db, keyId);

   const [total, rows] = await Promise.all([
      db.keyCircuitBreakerLog.count({ where: { keyId: creator.id } }),
      db.keyCircuitBreakerLog.findMany({
         where: { keyId: creator.id },
         orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
         take: limit,
         skip: offset,
      }),
   ]);

   return {
      keyId: creator.id,
      total,
      limit,
      offset,
      entries: rows.map((r: any) => ({
         id: r.id,
         keyId: r.keyId,
         action: r.action,
         velocityPct: r.velocityPct == null ? null : Number(r.velocityPct),
         thresholdPct: r.thresholdPct == null ? null : Number(r.thresholdPct),
         actorWallet: r.actorWallet ?? null,
         metadata: r.metadata ?? null,
         createdAt: new Date(r.createdAt).toISOString(),
      })),
   };
}

// ── Admin reset ────────────────────────────────────────────────────────────

export class ResetSignatureError extends Error {
   constructor(
      message: string,
      readonly status: 400 | 401 | 403 = 403
   ) {
      super(message);
      this.name = 'ResetSignatureError';
   }
}

export class BreakerNotTrippedError extends Error {
   constructor(keyId: string) {
      super(`Circuit breaker is not tripped for key ${keyId}`);
      this.name = 'BreakerNotTrippedError';
   }
}

export class BreakerKeyNotFoundError extends Error {
   constructor(keyId: string) {
      super(`Key not found: ${keyId}`);
      this.name = 'BreakerKeyNotFoundError';
   }
}

export class BreakerAdminPausedError extends Error {
   constructor(keyId: string) {
      super(
         `Trading for key ${keyId} is paused by an administrator; circuit breaker reset would lift an unrelated pause`
      );
      this.name = 'BreakerAdminPausedError';
   }
}

export class BreakerConcurrentModificationError extends Error {
   constructor(keyId: string) {
      super(
         `Concurrent modification while resetting circuit breaker for key ${keyId}; retry`
      );
      this.name = 'BreakerConcurrentModificationError';
   }
}

/**
 * The message an admin signs to reset a key's breaker. It binds the key and a
 * timestamp, so a signature cannot be reused for another key or replayed
 * after the tolerance window.
 */
export function buildResetCanonicalMessage(
   keyId: string,
   timestamp: string
): Buffer {
   return createHash('sha256')
      .update(`circuit-breaker-reset:${keyId}:${timestamp}`, 'utf8')
      .digest();
}

export function parseAdminSignerWallets(): string[] {
   const raw = envConfig.ADMIN_MULTISIG_WALLETS;
   if (!raw) return [];
   return raw
      .split(',')
      .map(w => w.trim())
      .filter(w => w.length > 0);
}

/**
 * Verify an admin reset signature. Fails closed: with no admin wallets
 * configured, no signature is accepted.
 *
 * @throws {ResetSignatureError}
 */
export function verifyResetSignature(params: {
   keyId: string;
   adminWallet: string;
   signature: string;
   timestamp: string;
   now?: number;
   adminWallets?: string[];
}): void {
   const admins = params.adminWallets ?? parseAdminSignerWallets();
   if (admins.length === 0) {
      throw new ResetSignatureError('No admin signer wallets are configured');
   }
   if (!admins.includes(params.adminWallet)) {
      throw new ResetSignatureError('Signer is not a configured admin wallet');
   }

   const ts = Number(params.timestamp);
   if (!/^\d+$/.test(params.timestamp) || !Number.isSafeInteger(ts)) {
      throw new ResetSignatureError(
         'Invalid timestamp — must be Unix milliseconds',
         400
      );
   }
   const age = (params.now ?? Date.now()) - ts;
   if (age < 0 || age > RESET_SIGNATURE_TOLERANCE_MS) {
      throw new ResetSignatureError(
         'Signature timestamp is invalid or expired (must be within 5 minutes)',
         401
      );
   }

   const sig = Buffer.from(params.signature, 'base64');
   if (sig.length !== 64) {
      throw new ResetSignatureError(
         'Invalid signature format — Ed25519 signatures must be 64 bytes',
         400
      );
   }

   let valid = false;
   try {
      valid = Keypair.fromPublicKey(params.adminWallet).verify(
         buildResetCanonicalMessage(params.keyId, params.timestamp),
         sig
      );
   } catch {
      valid = false;
   }
   if (!valid) {
      throw new ResetSignatureError('Invalid admin signature');
   }
}

/**
 * Reset a tripped breaker after the admin signature has been verified.
 * Canonicalizes the key id only after signature verification so the signed
 * path identifier stays bound to the signature.
 */
export async function resetPriceVelocityBreaker(
   db: any,
   keyId: string,
   adminWallet: string,
   options: { now?: Date; onChain?: OnChainBreakerState } = {}
): Promise<{
   keyId: string;
   tradingPaused: false;
   resetTripId: string | null;
   resetAt: string;
}> {
   const now = options.now ?? new Date();
   let canonicalKeyId: string;
   let result: { keyId: string; resetTripId: string | null; resetAt: string };

   try {
      result = await runInTransaction(
         db,
         async tx => {
            const creator = await resolveCircuitBreakerKeyId(tx, keyId);
            const canonicalId = creator.id;
            const [open, adminPause, lastReset] = await Promise.all([
               tx.priceVelocityBreakerTrip.findFirst({
                  where: {
                     keyId: canonicalId,
                     status: PRICE_VELOCITY_TRIP_STATUS.TRIPPED,
                  },
                  orderBy: { triggeredAt: 'desc' },
                  select: { id: true, triggeredAt: true },
               }),
               findLatestAdminPauseAction(tx, canonicalId),
               tx.keyCircuitBreakerLog.findFirst({
                  where: { keyId: canonicalId, action: 'reset' },
                  orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
                  select: { createdAt: true },
               }),
            ]);

            if (adminPause) {
               throw new BreakerAdminPausedError(canonicalId);
            }

            const lastResetAt = lastReset
               ? new Date(lastReset.createdAt)
               : null;
            const onChainUnresolved =
               Boolean(options.onChain?.active) &&
               Boolean(options.onChain?.triggeredAt) &&
               (!lastResetAt ||
                  new Date(options.onChain!.triggeredAt!).getTime() >
                     lastResetAt.getTime());
            if (!open && !onChainUnresolved) {
               throw new BreakerNotTrippedError(canonicalId);
            }

            if (open) {
               const closed = await tx.priceVelocityBreakerTrip.updateMany({
                  where: {
                     keyId: canonicalId,
                     status: PRICE_VELOCITY_TRIP_STATUS.TRIPPED,
                  },
                  data: {
                     status: PRICE_VELOCITY_TRIP_STATUS.RESET,
                     resetByWallet: adminWallet,
                     resetAt: now,
                  },
               });
               if (closed.count === 0) {
                  throw new BreakerNotTrippedError(canonicalId);
               }
            }

            await tx.creatorProfile.updateMany({
               where: { id: canonicalId, tradingPaused: true },
               data: { tradingPaused: false },
            });

            const resetAt = now.toISOString();
            await logCircuitBreakerAction(tx, {
               keyId: canonicalId,
               action: 'reset',
               actorWallet: adminWallet,
               metadata: {
                  tripId: open?.id ?? null,
                  onChainTripId: options.onChain?.latestTripId ?? null,
                  requestedKeyId: keyId !== canonicalId ? keyId : undefined,
                  resetAt,
               },
            });
            return { keyId: canonicalId, resetTripId: open?.id ?? null, resetAt };
         },
         'Serializable'
      );
      canonicalKeyId = result.keyId;
   } catch (error: any) {
      if (
         error?.code === 'P2034' ||
         /could not serialize|write conflict|deadlock/i.test(
            String(error?.message)
         )
      ) {
         throw new BreakerConcurrentModificationError(keyId);
      }
      throw error;
   }

   const event: CircuitBreakerResetEvent = {
      type: CIRCUIT_BREAKER_RESET_EVENT,
      keyId: canonicalKeyId,
      adminWallet,
      resetAt: result.resetAt,
   };
   logger.info(
      event,
      'Key price velocity circuit breaker reset; trading resumed'
   );
   safeEmit(CIRCUIT_BREAKER_RESET_EVENT, event);
   await emitAuditEvent({
      actor: adminWallet,
      action: CIRCUIT_BREAKER_RESET_EVENT,
      target: 'CreatorKey',
      targetId: canonicalKeyId,
      metadata: { tripId: result.resetTripId },
   });

   return {
      keyId: canonicalKeyId,
      tradingPaused: false,
      resetTripId: result.resetTripId,
      resetAt: result.resetAt,
   };
}
