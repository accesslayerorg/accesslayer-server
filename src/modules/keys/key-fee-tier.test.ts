import express from 'express';
import request from 'supertest';
import { prisma } from '../../utils/prisma.utils';
import { cacheGetJson, cacheSetJson } from '../../utils/redis.utils';
import { DEFAULT_JOB_BATCH_SIZE } from '../../constants/pagination.constants';
import { keyFeeTierRouter } from './key-fee-tier.routes';
import {
   calculateWallet24hVolume,
   DEFAULT_KEY_FEE_TIERS,
   getKeyFeeTier,
   KEY_FEE_TIER_CACHE_TTL_SECONDS,
   loadKeyFeeTiers,
   resolveKeyFeeTier,
   ROLLING_VOLUME_WINDOW_MS,
} from './key-fee-tier.service';

jest.mock('../../utils/prisma.utils', () => ({
   prisma: {
      keyFeeTier: {
         findMany: jest.fn(),
         upsert: jest.fn(),
      },
      trade: {
         findMany: jest.fn(),
      },
   },
}));

jest.mock('../../utils/redis.utils', () => ({
   cacheGetJson: jest.fn().mockResolvedValue(null),
   cacheSetJson: jest.fn().mockResolvedValue(undefined),
   cacheInvalidate: jest.fn().mockResolvedValue(undefined),
}));

const WALLET = `G${'A'.repeat(55)}`;
const OTHER_WALLET = `G${'B'.repeat(55)}`;
const KEY_ID = 'CKEYFEEKEYFEEKEYFEEKEYFEEKEYFEEKEYFEEKEYFEEKEYFEEKEYFEEKEY';

const app = express();
app.use('/v1/keys', keyFeeTierRouter);

function tierRows() {
   return DEFAULT_KEY_FEE_TIERS.map(tier => ({
      tierIndex: tier.tierIndex,
      // Prisma returns Decimal; the service narrows with String().
      volumeThreshold: tier.volumeThreshold.toString(),
      feeBps: tier.feeBps,
   }));
}

function mockTrades(prices: string[]) {
   (prisma.trade.findMany as jest.Mock).mockResolvedValueOnce(
      prices.map(price => ({ price }))
   );
}

describe('Key fee discount tier endpoint (#1534)', () => {
   beforeEach(() => {
      jest.clearAllMocks();
      // Reset queued *Once implementations too, so no test inherits another's.
      (prisma.trade.findMany as jest.Mock).mockReset();
      (prisma.keyFeeTier.findMany as jest.Mock).mockReset();
      (prisma.keyFeeTier.upsert as jest.Mock).mockReset();
      (cacheGetJson as jest.Mock).mockReset();
      (cacheSetJson as jest.Mock).mockReset();
      (cacheGetJson as jest.Mock).mockResolvedValue(null);
      (cacheSetJson as jest.Mock).mockResolvedValue(undefined);
      (prisma.keyFeeTier.findMany as jest.Mock).mockResolvedValue(tierRows());
      (prisma.keyFeeTier.upsert as jest.Mock).mockResolvedValue({});
   });

   describe('tier resolution', () => {
      it('returns the entry tier at zero volume with the gap to tier 1', () => {
         const { active, next, volumeToNextTier } = resolveKeyFeeTier(
            0n,
            [...DEFAULT_KEY_FEE_TIERS]
         );

         expect(active.feeBps).toBe(500);
         expect(active.tierIndex).toBe(0);
         expect(next?.tierIndex).toBe(1);
         expect(volumeToNextTier).toBe(1_000_000_000_000n);
      });

      it('keeps the lower tier one stroop below the threshold', () => {
         const { active } = resolveKeyFeeTier(
            999_999_999_999n,
            [...DEFAULT_KEY_FEE_TIERS]
         );

         expect(active.tierIndex).toBe(0);
         expect(active.feeBps).toBe(500);
      });

      it('promotes to the next tier exactly at the threshold', () => {
         const { active, next, volumeToNextTier } = resolveKeyFeeTier(
            1_000_000_000_000n,
            [...DEFAULT_KEY_FEE_TIERS]
         );

         expect(active.tierIndex).toBe(1);
         expect(active.feeBps).toBe(400);
         expect(next?.tierIndex).toBe(2);
         expect(volumeToNextTier).toBe(4_000_000_000_000n);
      });

      it('returns null volume_to_next_tier at the highest tier', () => {
         const { active, next, volumeToNextTier } = resolveKeyFeeTier(
            9_999_999_999_999n,
            [...DEFAULT_KEY_FEE_TIERS]
         );

         expect(active.tierIndex).toBe(2);
         expect(active.feeBps).toBe(300);
         expect(next).toBeNull();
         expect(volumeToNextTier).toBeNull();
      });

      it('resolves the correct tier when tiers arrive out of order', () => {
         const { active } = resolveKeyFeeTier(2_000_000_000_000n, [
            DEFAULT_KEY_FEE_TIERS[2],
            DEFAULT_KEY_FEE_TIERS[0],
            DEFAULT_KEY_FEE_TIERS[1],
         ]);

         expect(active.tierIndex).toBe(1);
      });
   });

   describe('rolling 24h volume', () => {
      it('sums only the wallet trades inside the rolling window', async () => {
         const now = new Date('2026-12-23T08:00:00.000Z');
         const findMany = prisma.trade.findMany as jest.Mock;
         findMany.mockImplementationOnce(
            async (args: {
               where: { timestamp: { gte: Date; lte: Date } };
            }) => {
               const { gte, lte } = args.where.timestamp;
               const trades = [
                  { price: '1000000000', timestamp: new Date('2026-12-23T07:00:00.000Z') },
                  { price: '2500000000', timestamp: new Date('2026-12-22T09:00:00.000Z') },
                  // Older than 24h: excluded by the query, so the fake DB
                  // helper filters it out the same way Postgres would.
                  { price: '9900000000', timestamp: new Date('2026-12-22T07:00:00.000Z') },
               ];
               return trades
                  .filter(t => t.timestamp >= gte && t.timestamp <= lte)
                  .map(t => ({ price: t.price }));
            }
         );

         const volume = await calculateWallet24hVolume(KEY_ID, WALLET, now);

         expect(volume).toBe(3_500_000_000n);
         expect(findMany).toHaveBeenCalledWith(
            expect.objectContaining({
               where: expect.objectContaining({
                  creatorId: KEY_ID,
                  buyer: WALLET,
                  timestamp: {
                     gte: new Date(now.getTime() - ROLLING_VOLUME_WINDOW_MS),
                     lte: now,
                  },
               }),
            })
         );
      });

      it('scopes the query to the requesting wallet', async () => {
         mockTrades([]);

         await calculateWallet24hVolume(KEY_ID, OTHER_WALLET);

         expect(prisma.trade.findMany).toHaveBeenCalledWith(
            expect.objectContaining({
               where: expect.objectContaining({ buyer: OTHER_WALLET }),
            })
         );
      });

      it('returns zero when the wallet has no trades in the window', async () => {
         mockTrades([]);

         await expect(
            calculateWallet24hVolume(KEY_ID, WALLET)
         ).resolves.toBe(0n);
      });

      it('pages through every trade in the window instead of stopping at one batch', async () => {
         const findMany = prisma.trade.findMany as jest.Mock;
         const firstPage = Array.from(
            { length: DEFAULT_JOB_BATCH_SIZE },
            (_, i) => ({
               id: `trade_${String(i).padStart(5, '0')}`,
               price: '10',
            })
         );
         findMany.mockResolvedValueOnce(firstPage).mockResolvedValueOnce([
            { id: 'trade_last_a', price: '5' },
            { id: 'trade_last_b', price: '7' },
         ]);

         const volume = await calculateWallet24hVolume(
            KEY_ID,
            WALLET,
            new Date()
         );

         expect(volume).toBe(10n * BigInt(DEFAULT_JOB_BATCH_SIZE) + 12n);
         expect(findMany).toHaveBeenCalledTimes(2);
         // The second read resumes right after the last id of the first page.
         expect(findMany.mock.calls[1][0]).toEqual(
            expect.objectContaining({
               cursor: { id: firstPage[firstPage.length - 1].id },
               skip: 1,
               take: DEFAULT_JOB_BATCH_SIZE,
            })
         );
      });
   });

   describe('getKeyFeeTier', () => {
      it('reports fee_bps, tier_index, volume_24h and volume_to_next_tier', async () => {
         mockTrades(['600000000000', '500000000000']);

         const result = await getKeyFeeTier(KEY_ID, WALLET);

         expect(result).toMatchObject({
            key_id: KEY_ID,
            wallet: WALLET,
            fee_bps: 400,
            tier_index: 1,
            volume_24h: '1100000000000',
            volume_to_next_tier: '3900000000000',
            next_tier_fee_bps: 300,
         });
      });

      it('returns null volume_to_next_tier at the highest tier', async () => {
         mockTrades(['6000000000000']);

         const result = await getKeyFeeTier(KEY_ID, WALLET);

         expect(result.tier_index).toBe(2);
         expect(result.fee_bps).toBe(300);
         expect(result.volume_24h).toBe('6000000000000');
         expect(result.volume_to_next_tier).toBeNull();
         expect(result.next_tier_fee_bps).toBeNull();
      });

      it('caches the response per wallet+key for 60s', async () => {
         mockTrades(['1000000000']);

         await getKeyFeeTier(KEY_ID, WALLET);

         expect(cacheSetJson).toHaveBeenCalledWith(
            `key:fee-tier:v1:${KEY_ID}:${WALLET}`,
            expect.objectContaining({ fee_bps: 500 }),
            KEY_FEE_TIER_CACHE_TTL_SECONDS
         );
         expect(KEY_FEE_TIER_CACHE_TTL_SECONDS).toBe(60);
      });

      it('serves a cache hit without touching the database', async () => {
         (cacheGetJson as jest.Mock).mockResolvedValueOnce({
            key_id: KEY_ID,
            wallet: WALLET,
            fee_bps: 300,
            tier_index: 2,
            volume_24h: '6000000000000',
            volume_to_next_tier: null,
            next_tier_fee_bps: null,
            window_seconds: 86_400,
         });

         const result = await getKeyFeeTier(KEY_ID, WALLET);

         expect(result.fee_bps).toBe(300);
         expect(prisma.trade.findMany).not.toHaveBeenCalled();
         expect(prisma.keyFeeTier.findMany).not.toHaveBeenCalled();
      });

      it('keeps wallet caching separate for each wallet', async () => {
         mockTrades(['1000000000']);
         await getKeyFeeTier(KEY_ID, WALLET);

         (cacheGetJson as jest.Mock).mockResolvedValueOnce(null);
         mockTrades(['2000000000000']);
         await getKeyFeeTier(KEY_ID, OTHER_WALLET);

         expect(cacheSetJson).toHaveBeenNthCalledWith(
            1,
            `key:fee-tier:v1:${KEY_ID}:${WALLET}`,
            expect.anything(),
            KEY_FEE_TIER_CACHE_TTL_SECONDS
         );
         expect(cacheSetJson).toHaveBeenNthCalledWith(
            2,
            `key:fee-tier:v1:${KEY_ID}:${OTHER_WALLET}`,
            expect.anything(),
            KEY_FEE_TIER_CACHE_TTL_SECONDS
         );
      });
   });

   describe('per-key tier config', () => {
      it('uses stored thresholds when the key has tier rows', async () => {
         (prisma.keyFeeTier.findMany as jest.Mock).mockResolvedValueOnce([
            { tierIndex: 0, volumeThreshold: '0', feeBps: 250 },
            { tierIndex: 1, volumeThreshold: '1000', feeBps: 200 },
         ]);
         mockTrades(['1500']);

         const result = await getKeyFeeTier(KEY_ID, WALLET);

         expect(result.fee_bps).toBe(200);
         expect(result.tier_index).toBe(1);
         expect(result.volume_to_next_tier).toBeNull();
      });

      it('seeds the default ladder when the key has no tiers yet', async () => {
         (prisma.keyFeeTier.findMany as jest.Mock).mockResolvedValueOnce([]);

         const tiers = await loadKeyFeeTiers(KEY_ID);

         expect(tiers).toHaveLength(DEFAULT_KEY_FEE_TIERS.length);
         expect(prisma.keyFeeTier.upsert).toHaveBeenCalledTimes(
            DEFAULT_KEY_FEE_TIERS.length
         );
         expect(prisma.keyFeeTier.upsert).toHaveBeenCalledWith(
            expect.objectContaining({
               where: {
                  keyId_tierIndex: { keyId: KEY_ID, tierIndex: 0 },
               },
            })
         );
      });
   });

   describe('GET /v1/keys/:keyId/fee-tier', () => {
      it('returns the tier payload for a valid wallet', async () => {
         mockTrades(['1100000000000']);

         const res = await request(app)
            .get(`/v1/keys/${KEY_ID}/fee-tier`)
            .query({ wallet: WALLET });

         expect(res.status).toBe(200);
         expect(res.body.success).toBe(true);
         expect(res.body.data).toMatchObject({
            key_id: KEY_ID,
            wallet: WALLET,
            fee_bps: 400,
            tier_index: 1,
            volume_24h: '1100000000000',
            volume_to_next_tier: '3900000000000',
         });
      });

      it('rejects a missing wallet with 400', async () => {
         const res = await request(app).get(`/v1/keys/${KEY_ID}/fee-tier`);

         expect(res.status).toBe(400);
         expect(res.body.success).toBe(false);
         expect(prisma.trade.findMany).not.toHaveBeenCalled();
      });

      it('rejects a malformed wallet address with 400', async () => {
         const res = await request(app)
            .get(`/v1/keys/${KEY_ID}/fee-tier`)
            .query({ wallet: 'not-a-stellar-address' });

         expect(res.status).toBe(400);
         expect(res.body.error.details?.[0]?.field).toBe('wallet');
      });
   });
});
