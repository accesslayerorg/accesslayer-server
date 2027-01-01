// prisma/seed.ts
//
// Deterministic, idempotent development seed. One command:
//
//   pnpm db:seed
//
// Seed code is split by domain under prisma/seed/. Refuses to run when
// NODE_ENV/MODE is "production". See docs/contributor-seed.md.

import { runSeed } from './seed/index';

runSeed().catch(error => {
   console.error('seed failed:', error);
   process.exit(1);
});
