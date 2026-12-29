import { randomUUID } from 'crypto';
import { prisma } from '../../utils/prisma.utils';
import { cacheGetJson, cacheSetJson, cacheInvalidate } from '../../utils/redis.utils';
import { broadcastSpotlightOutbid } from '../price-stream/price-stream.gateway';
import { KeyNotFoundError } from './key-fees.service';

const BIDS_CACHE_TTL_SECONDS = 10;
const AMOUNT_RE = /^\d+(\.\d{1,7})?$/;

export class BidTooLowError extends Error {
   readonly code = 'BID_TOO_LOW';
   constructor(currentHighest: string) {
      super(`Bid must be greater than current highest bid (${currentHighest})`);
      this.name = 'BidTooLowError';
   }
}

export class SpotlightEpochNotActiveError extends Error {
   readonly code = 'SPOTLIGHT_EPOCH_NOT_ACTIVE';
   constructor(keyId: string) {
      super(`No active spotlight epoch for key ${keyId}`);
      this.name = 'SpotlightEpochNotActiveError';
   }
}

type SpotlightEpoch = {
   id: string;
   keyId: string;
   endsAt: Date;
};

async function resolveKeyId(keyId: string): Promise<string> {
   const creator = await prisma.creatorProfile.findFirst({
      where: { OR: [{ id: keyId }, { handle: keyId }] },
      select: { id: true },
   });
   if (!creator) throw new KeyNotFoundError(keyId);
   return creator.id;
}

async function getCurrentEpoch(keyId: string): Promise<SpotlightEpoch | null> {
   const spotlight = await prisma.spotlight.findFirst({
      where: { keyId, endsAt: { gt: new Date() } },
      orderBy: { startsAt: 'desc' },
      select: { id: true, keyId: true, endsAt: true },
   });
   return spotlight;
}

function cacheKeyBids(keyId: string, epochId: string): string {
   return `keys:spotlight:bids:${keyId}:${epochId}`;
}

function cacheKeyMyBid(keyId: string, epochId: string, wallet: string): string {
   return `keys:spotlight:bids:${keyId}:${epochId}:me:${wallet}`;
}

function normalizeAmount(amount: string): string {
   const trimmed = amount.trim();
   if (!AMOUNT_RE.test(trimmed)) {
      throw new Error('Bid amount must be a positive decimal with up to 7 decimal places');
   }
   const [whole, frac = ''] = trimmed.split('.');
   const normalized = frac.length > 0 ? `${BigInt(whole || '0').toString()}.${frac}` : BigInt(whole).toString();
   if (Number(normalized) <= 0) {
      throw new Error('Bid amount must be greater than zero');
   }
   return normalized;
}

function toAmountString(value: unknown): string {
   if (value === null || value === undefined) return '0';
   return String(value);
}

function isGreaterDecimal(a: string, b: string): boolean {
   const scale = (v: string): bigint => {
      const [w, f = ''] = v.split('.');
      const frac = (f + '0000000').slice(0, 7);
      return BigInt(w || '0') * 10_000_000n + BigInt(frac || '0');
   };
   return scale(a) > scale(b);
}

export interface SpotlightBidView {
   id: string;
   key_id: string;
   wallet: string;
   amount: string;
   epoch_id: string;
   created_at: string;
}

export interface SpotlightBidsResponse {
   key_id: string;
   epoch_id: string | null;
   items: SpotlightBidView[];
}

export async function placeSpotlightBid(params: {
   keyId: string;
   wallet: string;
   amount: string;
}): Promise<{ bid: SpotlightBidView; previousHighestBidder: string | null }> {
   const keyId = await resolveKeyId(params.keyId);
   const epoch = await getCurrentEpoch(keyId);
   if (!epoch) throw new SpotlightEpochNotActiveError(keyId);

   const amount = normalizeAmount(params.amount);

   const result = await prisma.$transaction(async tx => {
      const highestRows = await tx.$queryRaw<Array<{ id: string; wallet: string; amount: unknown }>>`
         SELECT "id", "wallet", "amount"
         FROM "key_spotlight_bids"
         WHERE "keyId" = ${keyId} AND "epochId" = ${epoch.id}
         ORDER BY "amount" DESC, "createdAt" ASC, "id" ASC
         LIMIT 1
         FOR UPDATE
      `;
      const highest = highestRows[0] ?? null;
      const highestAmount = highest ? toAmountString(highest.amount) : '0';
      if (highest && !isGreaterDecimal(amount, highestAmount)) {
         throw new BidTooLowError(highestAmount);
      }
      if (!highest && !isGreaterDecimal(amount, '0')) {
         throw new BidTooLowError('0');
      }

      const createdRows = await tx.$queryRaw<Array<{ id: string; keyId: string; wallet: string; amount: unknown; epochId: string; createdAt: Date }>>`
         INSERT INTO "key_spotlight_bids" ("id", "keyId", "wallet", "amount", "epochId", "createdAt")
         VALUES (${`ksb_${randomUUID()}`}, ${keyId}, ${params.wallet}, ${amount}::decimal, ${epoch.id}, NOW())
         RETURNING "id", "keyId", "wallet", "amount", "epochId", "createdAt"
      `;
      const created = createdRows[0];
      if (!created) throw new Error('Failed to persist spotlight bid');

      return {
         bid: created,
         previousHighestBidder: highest?.wallet ?? null,
         previousHighestAmount: highestAmount,
      };
   });

   await cacheInvalidate(cacheKeyBids(keyId, epoch.id));
   await cacheInvalidate(cacheKeyMyBid(keyId, epoch.id, params.wallet));
   if (result.previousHighestBidder && result.previousHighestBidder !== params.wallet) {
      await cacheInvalidate(cacheKeyMyBid(keyId, epoch.id, result.previousHighestBidder));
      broadcastSpotlightOutbid({
         key_id: keyId,
         epoch_id: epoch.id,
         outbid_wallet: result.previousHighestBidder,
         new_highest_wallet: params.wallet,
         new_highest_amount: toAmountString(result.bid.amount),
         previous_highest_amount: result.previousHighestAmount,
         timestamp: new Date(result.bid.createdAt).toISOString(),
      });
   }

   return {
      bid: {
         id: result.bid.id,
         key_id: result.bid.keyId,
         wallet: result.bid.wallet,
         amount: toAmountString(result.bid.amount),
         epoch_id: result.bid.epochId,
         created_at: new Date(result.bid.createdAt).toISOString(),
      },
      previousHighestBidder: result.previousHighestBidder,
   };
}

export async function getSpotlightBidsForCurrentEpoch(
   keyId: string
): Promise<SpotlightBidsResponse> {
   const resolvedKeyId = await resolveKeyId(keyId);
   const epoch = await getCurrentEpoch(resolvedKeyId);
   if (!epoch) {
      return { key_id: resolvedKeyId, epoch_id: null, items: [] };
   }
   const cacheKey = cacheKeyBids(resolvedKeyId, epoch.id);
   const cached = await cacheGetJson<SpotlightBidsResponse>(cacheKey);
   if (cached) return cached;

   const rows = await prisma.$queryRaw<Array<{ id: string; keyId: string; wallet: string; amount: unknown; epochId: string; createdAt: Date }>>`
      SELECT "id", "keyId", "wallet", "amount", "epochId", "createdAt"
      FROM "key_spotlight_bids"
      WHERE "keyId" = ${resolvedKeyId} AND "epochId" = ${epoch.id}
      ORDER BY "amount" DESC, "createdAt" ASC, "id" ASC
   `;
   const body: SpotlightBidsResponse = {
      key_id: resolvedKeyId,
      epoch_id: epoch.id,
      items: rows.map(r => ({
         id: r.id,
         key_id: r.keyId,
         wallet: r.wallet,
         amount: toAmountString(r.amount),
         epoch_id: r.epochId,
         created_at: new Date(r.createdAt).toISOString(),
      })),
   };
   await cacheSetJson(cacheKey, body, BIDS_CACHE_TTL_SECONDS);
   return body;
}

export async function getMySpotlightBidForCurrentEpoch(
   keyId: string,
   wallet: string
): Promise<{ key_id: string; epoch_id: string | null; bid: SpotlightBidView | null }> {
   const resolvedKeyId = await resolveKeyId(keyId);
   const epoch = await getCurrentEpoch(resolvedKeyId);
   if (!epoch) {
      return { key_id: resolvedKeyId, epoch_id: null, bid: null };
   }
   const cacheKey = cacheKeyMyBid(resolvedKeyId, epoch.id, wallet);
   const cached = await cacheGetJson<{ key_id: string; epoch_id: string | null; bid: SpotlightBidView | null }>(cacheKey);
   if (cached) return cached;

   const rows = await prisma.$queryRaw<Array<{ id: string; keyId: string; wallet: string; amount: unknown; epochId: string; createdAt: Date }>>`
      SELECT "id", "keyId", "wallet", "amount", "epochId", "createdAt"
      FROM "key_spotlight_bids"
      WHERE "keyId" = ${resolvedKeyId} AND "epochId" = ${epoch.id} AND "wallet" = ${wallet}
      ORDER BY "amount" DESC, "createdAt" DESC, "id" DESC
      LIMIT 1
   `;
   const row = rows[0] ?? null;
   const body = {
      key_id: resolvedKeyId,
      epoch_id: epoch.id,
      bid: row
         ? {
              id: row.id,
              key_id: row.keyId,
              wallet: row.wallet,
              amount: toAmountString(row.amount),
              epoch_id: row.epochId,
              created_at: new Date(row.createdAt).toISOString(),
           }
         : null,
   };
   await cacheSetJson(cacheKey, body, BIDS_CACHE_TTL_SECONDS);
   return body;
}
