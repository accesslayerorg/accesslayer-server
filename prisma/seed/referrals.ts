import type { SeedContext } from './context';

export async function seedReferrals(ctx: SeedContext): Promise<void> {
   const { prisma, plan, creatorIds } = ctx;

   const referrers = [...new Set(plan.referrals.map(r => r.referrer))];
   for (const w of referrers) {
      const code = plan.referrals.find(r => r.referrer === w)!.code;
      await prisma.referralCode.upsert({
         where: { walletAddress: w },
         create: { walletAddress: w, code },
         update: { code },
      });
   }

   let n = 0;
   for (const r of plan.referrals) {
      n += 1;
      const keyId = r.firstTradeHandle
         ? creatorIds.get(r.firstTradeHandle)
         : null;
      const data = {
         referrerAddress: r.referrer,
         referralCode: r.code,
         firstTradeAt: r.firstTradeAt,
         firstTradeKeyId: keyId ?? null,
      };
      await prisma.referral.upsert({
         where: { refereeAddress: r.referee },
         create: { refereeAddress: r.referee, ...data },
         update: data,
      });

      if (r.firstTradeAt && keyId) {
         const ev = {
            walletAddress: r.referrer,
            keyId,
            creatorId: keyId,
            refereeAddress: r.referee,
            amount: r.rewardXlm,
            tierMultiplier: r.tierMultiplier,
            txHash: r.txHash,
            eventIndex: 0,
            createdAt: r.firstTradeAt,
         };
         const id = `seed-referral-event-${String(n).padStart(4, '0')}`;
         await prisma.referralEvent.upsert({
            where: { id },
            create: { id, ...ev },
            update: ev,
         });
      }
   }

   const total = plan.referrals.reduce((s, r) => s + r.rewardXlm, 0);
   for (const w of referrers) {
      await prisma.referralTier.upsert({
         where: { walletAddress: w },
         create: { walletAddress: w, tier: 1, cumulativeVolume: total },
         update: { tier: 1, cumulativeVolume: total },
      });
   }
   console.log(`✓ seeded ${plan.referrals.length} referrals`);
}
