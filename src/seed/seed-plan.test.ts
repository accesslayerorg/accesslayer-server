import { SEED_USERS, buildSeedPlan } from '../../prisma/seed/plan';
import {
   SeedProductionError,
   assertNotProduction,
} from '../../prisma/seed/guard';

describe('seed plan', () => {
   const plan = buildSeedPlan();

   it('is deterministic', () => {
      expect(JSON.stringify(buildSeedPlan())).toBe(JSON.stringify(plan));
   });

   it('covers every domain with data', () => {
      expect(plan.trades.length).toBeGreaterThan(0);
      expect(plan.holdings.length).toBeGreaterThan(0);
      expect(plan.follows.length).toBeGreaterThan(0);
      expect(plan.comments.length).toBeGreaterThan(0);
      expect(plan.pushSubscriptions.length).toBeGreaterThan(0);
      expect(plan.proposals.length).toBeGreaterThan(0);
      expect(plan.stakes.length).toBeGreaterThan(0);
      expect(plan.referrals.length).toBeGreaterThan(0);
   });

   it('has unique natural keys so upserts never duplicate', () => {
      const unique = (xs: string[]) => expect(new Set(xs).size).toBe(xs.length);
      unique(
         plan.trades.map(
            t => `${t.ledger}|${t.txHash}|${t.timestamp.toISOString()}`
         )
      );
      unique(plan.holdings.map(h => `${h.ownerAddress}|${h.handle}`));
      unique(plan.follows.map(f => `${f.follower}|${f.handle}`));
      unique(plan.comments.map(c => c.id));
      unique(plan.stakes.map(s => s.id));
      unique(plan.activities.map(a => a.id));
      unique(plan.referrals.map(r => r.referee));
      unique(plan.pushSubscriptions.map(p => p.endpoint));
   });

   it('keeps holdings, trades and supply consistent', () => {
      for (const u of SEED_USERS) {
         const net = plan.trades
            .filter(t => t.handle === u.handle)
            .reduce(
               (s, t) => s + (t.side === 'buy' ? t.quantity : -t.quantity),
               0
            );
         const held = plan.holdings
            .filter(h => h.handle === u.handle)
            .reduce((s, h) => s + h.balance, 0);
         expect(held).toBe(net);
         expect(plan.supply[u.handle]).toBe(net);
      }
      for (const h of plan.holdings) {
         expect(h.balance).toBeGreaterThanOrEqual(0);
         expect(h.costBasisXlm).toBeGreaterThanOrEqual(0);
      }
   });

   it('never sells more than the seller holds at that point in time', () => {
      const bal = new Map<string, number>();
      for (const t of plan.trades) {
         const k = `${t.buyer}|${t.handle}`;
         const next =
            (bal.get(k) ?? 0) + (t.side === 'buy' ? t.quantity : -t.quantity);
         expect(next).toBeGreaterThanOrEqual(0);
         bal.set(k, next);
      }
   });

   it('keeps stakes within holdings and votes within stakes', () => {
      for (const s of plan.stakes) {
         const owner = plan.holdings.find(
            h => h.ownerAddress === s.wallet && h.handle === s.handle
         );
         expect(owner).toBeDefined();
         const staked = plan.stakes
            .filter(x => x.wallet === s.wallet && x.handle === s.handle)
            .reduce((sum, x) => sum + x.amount, 0);
         expect(staked).toBeLessThanOrEqual(owner!.balance);
      }
      for (const p of plan.proposals) {
         const total = p.votes.reduce((s, v) => s + v.weight, 0);
         expect(total).toBeLessThanOrEqual(p.snapshotTotalWeight);
         for (const v of p.votes) {
            const staked = plan.stakes
               .filter(s => s.wallet === v.voter && s.handle === p.handle)
               .reduce((sum, s) => sum + s.amount, 0);
            expect(v.weight).toBe(staked);
         }
      }
   });

   it('references only seeded wallets and replies point at existing parents', () => {
      const wallets = new Set(SEED_USERS.map(u => u.walletAddress));
      plan.trades.forEach(t => expect(wallets.has(t.buyer)).toBe(true));
      plan.referrals.forEach(r => {
         expect(wallets.has(r.referrer)).toBe(true);
         expect(wallets.has(r.referee)).toBe(true);
         expect(r.referrer).not.toBe(r.referee);
      });
      const ids = plan.comments.map(c => c.id);
      plan.comments
         .filter(c => c.parentId)
         .forEach(c =>
            expect(ids.indexOf(c.parentId!)).toBeLessThan(ids.indexOf(c.id))
         );
   });
});

describe('seed production guard', () => {
   it('refuses NODE_ENV=production and MODE=production', () => {
      expect(() => assertNotProduction({ NODE_ENV: 'production' })).toThrow(
         SeedProductionError
      );
      expect(() => assertNotProduction({ MODE: 'Production' })).toThrow(
         SeedProductionError
      );
   });

   it('allows development and test', () => {
      expect(() =>
         assertNotProduction({ NODE_ENV: 'development' })
      ).not.toThrow();
      expect(() =>
         assertNotProduction({ NODE_ENV: 'test', MODE: 'test' })
      ).not.toThrow();
      expect(() => assertNotProduction({})).not.toThrow();
   });
});
