// prisma/seed/verify.ts
//
// Checks seeded data against the database. Used by CI:
//   verify.ts --write counts.json     record row counts + check consistency
//   verify.ts --compare counts.json   fail if counts changed (duplicates)

import { PrismaClient } from '@prisma/client';
import { readFileSync, writeFileSync } from 'fs';

async function main() {
   const prisma = new PrismaClient();
   try {
      const counts = {
         users: await prisma.user.count(),
         creators: await prisma.creatorProfile.count(),
         trades: await prisma.trade.count(),
         holdings: await prisma.keyOwnership.count(),
         follows: await prisma.follow.count(),
         walletFollows: await prisma.walletCreatorFollow.count(),
         comments: await prisma.comment.count(),
         pushSubscriptions: await prisma.pushSubscription.count(),
         activities: await prisma.activity.count(),
         stakingPositions: await prisma.stakingPosition.count(),
         proposals: await prisma.governanceProposal.count(),
         votes: await prisma.governanceVote.count(),
         referrals: await prisma.referral.count(),
         referralEvents: await prisma.referralEvent.count(),
      };
      for (const [k, v] of Object.entries(counts)) {
         if (v === 0) throw new Error(`expected seeded ${k} but found none`);
      }

      const errors: string[] = [];
      const creators = await prisma.creatorProfile.findMany();
      for (const c of creators) {
         const holdings = await prisma.keyOwnership.findMany({
            where: { creatorId: c.id },
         });
         const held = holdings.reduce((s, h) => s + Number(h.balance), 0);
         if (held !== Number(c.circulatingSupply)) {
            errors.push(
               `${c.handle}: holdings ${held} != supply ${c.circulatingSupply}`
            );
         }
         const trades = await prisma.trade.findMany({
            where: { creatorId: c.id },
         });
         const net = trades.reduce(
            (s, t) => s + (t.type === 'sell' ? -1 : 1) * Number(t.quantity),
            0
         );
         if (net !== held)
            errors.push(`${c.handle}: net trades ${net} != holdings ${held}`);
      }
      for (const s of await prisma.stakingPosition.findMany()) {
         const h = await prisma.keyOwnership.findFirst({
            where: { ownerAddress: s.wallet, creatorId: s.keyId ?? undefined },
         });
         if (!h || Number(h.balance) < Number(s.amount)) {
            errors.push(`stake ${s.id} exceeds holding balance`);
         }
      }
      if (errors.length) throw new Error(errors.join('\n'));

      const [flag, file] = process.argv.slice(2);
      if (flag === '--write') writeFileSync(file, JSON.stringify(counts));
      if (flag === '--compare') {
         const before = JSON.parse(readFileSync(file, 'utf8'));
         if (JSON.stringify(before) !== JSON.stringify(counts)) {
            throw new Error(
               `row counts changed after re-seed: ${JSON.stringify(before)} -> ${JSON.stringify(counts)}`
            );
         }
      }
      console.log('seed verification passed', counts);
   } finally {
      await prisma.$disconnect();
   }
}

main().catch(e => {
   console.error(e);
   process.exit(1);
});
