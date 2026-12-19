// prisma/seed/guard.ts
//
// The seed writes well-known fake accounts with a shared password. It must
// never run against a production environment.

export class SeedProductionError extends Error {
   constructor(reason: string) {
      super(`Refusing to run the database seed: ${reason}`);
      this.name = 'SeedProductionError';
   }
}

/**
 * Throws when the environment looks like production. There is deliberately
 * no override flag.
 */
export function assertNotProduction(
   env: Record<string, string | undefined> = process.env
): void {
   const flags = [env.NODE_ENV, env.MODE, env.APP_ENV, env.VERCEL_ENV]
      .filter((v): v is string => Boolean(v))
      .map(v => v.trim().toLowerCase());
   const hit = flags.find(v => v === 'production' || v === 'prod');
   if (hit) {
      throw new SeedProductionError(
         `environment is set to "${hit}". The seed is for local development and CI only.`
      );
   }
}
