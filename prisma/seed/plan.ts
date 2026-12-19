// prisma/seed/plan.ts
//
// Pure, deterministic description of everything the seed writes. No database
// access and no clock/random reads, so the same plan is produced on every run
// and its internal consistency can be unit-tested without Postgres.

export const SEED_PASSWORD = 'localdev-password-1';

/** Fixed reference time; every seeded timestamp is derived from it. */
export const SEED_EPOCH = new Date('2025-01-01T00:00:00.000Z');
const HOUR = 3_600_000;
const DAY = 24 * HOUR;
const at = (offsetMs: number) => new Date(SEED_EPOCH.getTime() + offsetMs);

export interface SeedUser {
   email: string;
   firstName: string;
   lastName: string;
   handle: string;
   displayName: string;
   bio: string;
   walletAddress: string;
   isVerified: boolean;
}

export const SEED_USERS: SeedUser[] = [
   {
      email: 'alice.creator@example.test',
      firstName: 'Alice',
      lastName: 'Example',
      handle: 'alice',
      displayName: 'Alice Example',
      bio: 'Verified creator for local development.',
      walletAddress:
         'GA7XLM00000000000000000000000000000000000000000000000ALICE',
      isVerified: true,
   },
   {
      email: 'bob.creator@example.test',
      firstName: 'Bob',
      lastName: 'Example',
      handle: 'bob',
      displayName: 'Bob Example',
      bio: 'Unverified creator for local development.',
      walletAddress:
         'GA7XLM000000000000000000000000000000000000000000000000BOB00',
      isVerified: false,
   },
   {
      email: 'charlie.fan@example.test',
      firstName: 'Charlie',
      lastName: 'Fan',
      handle: 'charlie',
      displayName: 'Charlie Fan',
      bio: 'Fan/holder account for ownership-check testing.',
      walletAddress:
         'GA7XLM0000000000000000000000000000000000000000000000CHARLIE',
      isVerified: false,
   },
];

const wallet = (handle: string): string => {
   const u = SEED_USERS.find(x => x.handle === handle);
   if (!u) throw new Error(`unknown seed handle ${handle}`);
   return u.walletAddress;
};

export type TradeSide = 'buy' | 'sell';

export interface SeedTrade {
   /** Stable key used to derive ledger/txHash. */
   key: string;
   buyer: string; // trader wallet (buyer column holds the acting wallet)
   handle: string; // creator key traded
   side: TradeSide;
   quantity: number;
   /** Price per key in stroops (7 decimals), as a string like the Trade table. */
   price: number;
   ledger: number;
   txHash: string;
   timestamp: Date;
}

interface TradeSpec {
   wallet: string;
   handle: string;
   side: TradeSide;
   qty: number;
   price: number;
}

// Chronological trade script. Sells never exceed the seller's balance.
const TRADE_SCRIPT: TradeSpec[] = [
   {
      wallet: 'alice',
      handle: 'alice',
      side: 'buy',
      qty: 100,
      price: 1_000_000,
   },
   { wallet: 'bob', handle: 'bob', side: 'buy', qty: 80, price: 1_000_000 },
   {
      wallet: 'charlie',
      handle: 'alice',
      side: 'buy',
      qty: 40,
      price: 1_050_000,
   },
   { wallet: 'charlie', handle: 'bob', side: 'buy', qty: 25, price: 1_020_000 },
   { wallet: 'bob', handle: 'alice', side: 'buy', qty: 15, price: 1_080_000 },
   { wallet: 'alice', handle: 'bob', side: 'buy', qty: 10, price: 1_040_000 },
   {
      wallet: 'charlie',
      handle: 'alice',
      side: 'sell',
      qty: 10,
      price: 1_100_000,
   },
   {
      wallet: 'charlie',
      handle: 'charlie',
      side: 'buy',
      qty: 50,
      price: 1_000_000,
   },
   {
      wallet: 'alice',
      handle: 'charlie',
      side: 'buy',
      qty: 20,
      price: 1_010_000,
   },
   { wallet: 'bob', handle: 'alice', side: 'sell', qty: 5, price: 1_120_000 },
];

export interface SeedHolding {
   ownerAddress: string;
   handle: string;
   balance: number;
   /** Total cost basis in stroops-weighted units (qty * price / 1e7 XLM). */
   costBasisXlm: number;
   lastBuyAt: Date | null;
}

export interface SeedSnapshot {
   handle: string;
   currentPrice: number;
   price24hAgo: number;
   lastTradeAt: Date;
}

export interface SeedComment {
   id: string;
   handle: string;
   author: string;
   parentId: string | null;
   body: string;
   hidden: boolean;
   createdAt: Date;
}

export interface SeedStake {
   id: string;
   wallet: string;
   handle: string;
   amount: number;
   lockPeriodSeconds: number;
   tier: number;
   lockedAt: Date;
}

export interface SeedProposal {
   handle: string;
   proposalId: string;
   title: string;
   options: string[];
   snapshotLedger: number;
   snapshotTotalWeight: number;
   expiresAt: Date;
   votes: { voter: string; optionIndex: number; weight: number }[];
}

export interface SeedReferral {
   referrer: string;
   referee: string;
   code: string;
   firstTradeAt: Date | null;
   firstTradeHandle: string | null;
   rewardXlm: number;
   tierMultiplier: number;
   txHash: string | null;
}

export interface SeedPlan {
   trades: SeedTrade[];
   holdings: SeedHolding[];
   supply: Record<string, number>;
   snapshots: SeedSnapshot[];
   follows: { follower: string; handle: string }[];
   comments: SeedComment[];
   pushSubscriptions: { wallet: string; endpoint: string; events: string[] }[];
   activities: {
      id: string;
      type: 'KEY_BOUGHT' | 'KEY_SOLD' | 'GOVERNANCE_VOTE_CAST';
      actor: string;
      handle: string;
      amount: number;
      createdAt: Date;
   }[];
   stakes: SeedStake[];
   stakingTiers: {
      tier: number;
      name: string;
      lockPeriodSeconds: number;
      multiplier: number;
   }[];
   proposals: SeedProposal[];
   referrals: SeedReferral[];
}

const pad = (n: number, width = 4) => String(n).padStart(width, '0');

export function buildSeedPlan(): SeedPlan {
   const handles = SEED_USERS.map(u => u.handle);

   // --- trades -> holdings -> supply -------------------------------------
   const trades: SeedTrade[] = TRADE_SCRIPT.map((t, i) => ({
      key: `seed-trade-${pad(i + 1)}`,
      buyer: wallet(t.wallet),
      handle: t.handle,
      side: t.side,
      quantity: t.qty,
      price: t.price,
      ledger: 1_000_000 + i + 1,
      txHash: `seed${pad(i + 1, 60)}`,
      timestamp: at((i + 1) * 6 * HOUR),
   }));

   const book = new Map<string, SeedHolding>();
   for (const t of trades) {
      const k = `${t.buyer}|${t.handle}`;
      const h =
         book.get(k) ??
         ({
            ownerAddress: t.buyer,
            handle: t.handle,
            balance: 0,
            costBasisXlm: 0,
            lastBuyAt: null,
         } as SeedHolding);
      const xlm = (t.quantity * t.price) / 10_000_000;
      if (t.side === 'buy') {
         h.balance += t.quantity;
         h.costBasisXlm += xlm;
         h.lastBuyAt = t.timestamp;
      } else {
         const avg = h.balance > 0 ? h.costBasisXlm / h.balance : 0;
         h.balance -= t.quantity;
         h.costBasisXlm -= avg * t.quantity;
      }
      book.set(k, h);
   }
   const holdings = [...book.values()].map(h => ({
      ...h,
      costBasisXlm: Math.round(h.costBasisXlm * 1e7) / 1e7,
   }));

   const supply: Record<string, number> = {};
   for (const handle of handles) {
      supply[handle] = holdings
         .filter(h => h.handle === handle)
         .reduce((sum, h) => sum + h.balance, 0);
   }

   const snapshots: SeedSnapshot[] = handles.map(handle => {
      const list = trades.filter(t => t.handle === handle);
      const last = list[list.length - 1];
      return {
         handle,
         currentPrice: last.price,
         price24hAgo: list[0].price,
         lastTradeAt: last.timestamp,
      };
   });

   // --- social -----------------------------------------------------------
   const follows = [
      { follower: 'charlie', handle: 'alice' },
      { follower: 'charlie', handle: 'bob' },
      { follower: 'bob', handle: 'alice' },
      { follower: 'alice', handle: 'bob' },
      { follower: 'alice', handle: 'charlie' },
   ].map(f => ({ follower: wallet(f.follower), handle: f.handle }));

   const comments: SeedComment[] = [
      {
         id: 'seed-comment-0001',
         handle: 'alice',
         author: wallet('charlie'),
         parentId: null,
         body: 'Great first week, thanks for the perks!',
         hidden: false,
         createdAt: at(2 * DAY),
      },
      {
         id: 'seed-comment-0002',
         handle: 'alice',
         author: wallet('alice'),
         parentId: 'seed-comment-0001',
         body: 'Glad you like them. More coming soon.',
         hidden: false,
         createdAt: at(2 * DAY + HOUR),
      },
      {
         id: 'seed-comment-0003',
         handle: 'alice',
         author: wallet('bob'),
         parentId: null,
         body: 'This comment was hidden by moderation.',
         hidden: true,
         createdAt: at(3 * DAY),
      },
      {
         id: 'seed-comment-0004',
         handle: 'bob',
         author: wallet('charlie'),
         parentId: null,
         body: 'Holding my bob keys for the long run.',
         hidden: false,
         createdAt: at(3 * DAY + HOUR),
      },
   ];

   const pushSubscriptions = SEED_USERS.map(u => ({
      wallet: u.walletAddress,
      endpoint: `https://push.example.test/seed/${u.handle}`,
      events: ['key_bought', 'new_follower', 'governance_proposal'],
   }));

   // --- governance & staking ---------------------------------------------
   const stakingTiers = [
      {
         tier: 1,
         name: 'Bronze',
         lockPeriodSeconds: 7 * 86_400,
         multiplier: 1.0,
      },
      {
         tier: 2,
         name: 'Silver',
         lockPeriodSeconds: 30 * 86_400,
         multiplier: 1.25,
      },
      {
         tier: 3,
         name: 'Gold',
         lockPeriodSeconds: 90 * 86_400,
         multiplier: 1.5,
      },
   ];

   const stakes: SeedStake[] = [
      {
         id: 'seed-stake-0001',
         wallet: wallet('charlie'),
         handle: 'alice',
         amount: 20,
         lockPeriodSeconds: 30 * 86_400,
         tier: 2,
         lockedAt: at(10 * DAY),
      },
      {
         id: 'seed-stake-0002',
         wallet: wallet('alice'),
         handle: 'alice',
         amount: 50,
         lockPeriodSeconds: 90 * 86_400,
         tier: 3,
         lockedAt: at(10 * DAY),
      },
      {
         id: 'seed-stake-0003',
         wallet: wallet('bob'),
         handle: 'bob',
         amount: 40,
         lockPeriodSeconds: 7 * 86_400,
         tier: 1,
         lockedAt: at(11 * DAY),
      },
   ];

   const stakedFor = (handle: string, w: string) =>
      stakes
         .filter(s => s.handle === handle && s.wallet === w)
         .reduce((sum, s) => sum + s.amount, 0);

   // Voting weight = staked balance. Snapshot total = sum of all stakes.
   const aliceVoters = [wallet('alice'), wallet('charlie')];
   const aliceVotes = [
      {
         voter: aliceVoters[0],
         optionIndex: 0,
         weight: stakedFor('alice', aliceVoters[0]),
      },
      {
         voter: aliceVoters[1],
         optionIndex: 1,
         weight: stakedFor('alice', aliceVoters[1]),
      },
   ];
   const proposals: SeedProposal[] = [
      {
         handle: 'alice',
         proposalId: 'seed-proposal-1',
         title: 'Next perk drop: exclusive stream or merch?',
         options: ['Exclusive stream', 'Merch'],
         snapshotLedger: 1_000_010,
         snapshotTotalWeight: stakes
            .filter(s => s.handle === 'alice')
            .reduce((sum, s) => sum + s.amount, 0),
         expiresAt: at(365 * DAY),
         votes: aliceVotes,
      },
   ];

   // --- referrals --------------------------------------------------------
   const referrals: SeedReferral[] = [
      {
         referrer: wallet('alice'),
         referee: wallet('charlie'),
         code: 'ALICE-SEED',
         firstTradeAt: trades[2].timestamp, // charlie's first buy
         firstTradeHandle: 'alice',
         // 1% of that trade's XLM volume
         rewardXlm:
            Math.round(((40 * 1_050_000) / 10_000_000) * 0.01 * 1e7) / 1e7,
         tierMultiplier: 1.0,
         txHash: trades[2].txHash,
      },
      {
         referrer: wallet('alice'),
         referee: wallet('bob'),
         code: 'ALICE-SEED',
         firstTradeAt: null,
         firstTradeHandle: null,
         rewardXlm: 0,
         tierMultiplier: 1.0,
         txHash: null,
      },
   ];

   const activities = trades.map((t, i) => ({
      id: `seed-activity-${pad(i + 1)}`,
      type: (t.side === 'buy' ? 'KEY_BOUGHT' : 'KEY_SOLD') as
         | 'KEY_BOUGHT'
         | 'KEY_SOLD',
      actor: t.buyer,
      handle: t.handle,
      amount: t.quantity,
      createdAt: t.timestamp,
   }));

   return {
      trades,
      holdings,
      supply,
      snapshots,
      follows,
      comments,
      pushSubscriptions,
      activities,
      stakes,
      stakingTiers,
      proposals,
      referrals,
   };
}
