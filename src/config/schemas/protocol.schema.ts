import { z } from 'zod';
import { booleanCoerce, optionalNonEmptyString } from './helpers';

/**
 * Protocol economics: key lockup, staking periods, revenue distribution,
 * referrals, admin multisig, flash loan guard, and protocol escape hatch.
 */
export const protocolSchema = z.object({
   // Key trade lockup
   LOCKUP_DURATION_SECONDS: z.coerce.number().int().nonnegative().default(0),

   // Staking lock period options (#881): comma-separated `name=seconds`
   // pairs. Clients pick one by name when staking; the lock expires
   // `seconds` after the stake is created.
   STAKING_LOCK_PERIOD_OPTIONS: z
      .string()
      .default(
         'flexible=0,30d=2592000,90d=7776000,180d=15552000,365d=31536000'
      ),

   // Protocol revenue distribution (#883): length of each distribution
   // cycle in days. Trading fees are aggregated into a pool per cycle and
   // claimed proportionally to stake weight (see src/modules/revenue).
   REVENUE_DISTRIBUTION_CYCLE_DAYS: z.coerce
      .number()
      .int()
      .positive()
      .default(7),

   // Referral programme (#910): share of a referred wallet's first trade
   // paid to the referrer, in basis points (500 = 5%). Paid once per
   // referee, on their first trade only (see src/modules/referrals).
   REFERRAL_REWARD_BPS: z.coerce.number().int().nonnegative().default(500),

   // Referral abuse detection (#1241): comma-separated Stellar addresses
   // of known high-volume funders (exchange or anchor hot wallets). Wallets
   // funded by these accounts are not treated as sharing a funding source
   // or forming a sybil cluster, since many unrelated users share them.
   REFERRAL_ABUSE_FUNDER_ALLOWLIST: optionalNonEmptyString,

   // 2-of-3 admin multisig set for key deprecation (#882). Comma-separated
   // Stellar addresses of the admin quorum. When unset, deprecation still
   // requires two distinct valid admin signatures but no allowlist is
   // enforced (development default).
   ADMIN_MULTISIG_WALLETS: optionalNonEmptyString,

   // Flash loan guard (#938): violations indexed from
   // FlashLoanGuardTriggered contract events. A wallet that reaches
   // FLASH_LOAN_VIOLATION_THRESHOLD uncleared violations is alerted and,
   // when FLASH_LOAN_AUTO_SUSPEND_ENABLED is true, suspended for
   // FLASH_LOAN_SUSPENSION_DURATION_HOURS (0 = indefinite, lifted once the
   // violation history ages out). Violations older than
   // FLASH_LOAN_VIOLATION_COOLDOWN_HOURS stop counting towards the
   // threshold and are cleared by the cleanup job.
   FLASH_LOAN_VIOLATION_THRESHOLD: z.coerce
      .number()
      .int()
      .positive()
      .default(3),
   FLASH_LOAN_AUTO_SUSPEND_ENABLED: booleanCoerce.default(true),
   FLASH_LOAN_VIOLATION_COOLDOWN_HOURS: z.coerce
      .number()
      .int()
      .positive()
      .default(24),
   FLASH_LOAN_SUSPENSION_DURATION_HOURS: z.coerce
      .number()
      .int()
      .nonnegative()
      .default(0),
   FLASH_LOAN_CLEANUP_ENABLED: booleanCoerce.default(true),
   FLASH_LOAN_CLEANUP_INTERVAL_MINUTES: z.coerce
      .number()
      .int()
      .positive()
      .default(60),

   // Token rescues above this amount (base units) send one alert. Unset disables alerts (#1271).
   TOKEN_RESCUE_ALERT_THRESHOLD: optionalNonEmptyString,

   // Ledgers after a protocol pause before escape redemptions open (#1265).
   PROTOCOL_ESCAPE_DELAY_LEDGERS: z.coerce.number().int().nonnegative().default(17280),
});
