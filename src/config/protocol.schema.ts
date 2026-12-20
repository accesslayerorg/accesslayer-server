import { z } from 'zod';
import { booleanCoerce, optionalNonEmptyString } from './helpers';

/**
 * Protocol economics, trading rules, referrals, admin governance, and
 * on-chain safety mechanisms.
 */
export const protocolSchema = z.object({
   // Key trade lockup: seconds between a buy and when keys unlock for resale.
   LOCKUP_DURATION_SECONDS: z.coerce.number().int().nonnegative().default(0),

   // Staking lock period options (#881): comma-separated `name=seconds` pairs.
   // Clients pick one by name when staking; the lock expires `seconds` after
   // the stake is created.
   STAKING_LOCK_PERIOD_OPTIONS: z
      .string()
      .default(
         'flexible=0,30d=2592000,90d=7776000,180d=15552000,365d=31536000'
      ),

   // Protocol revenue distribution (#883): length of each distribution cycle
   // in days. Trading fees are aggregated into a pool per cycle and claimed
   // proportionally to stake weight (see src/modules/revenue).
   REVENUE_DISTRIBUTION_CYCLE_DAYS: z.coerce
      .number()
      .int()
      .positive()
      .default(7),

   // Referral programme (#910): share of a referred wallet's first trade paid
   // to the referrer, in basis points (500 = 5%). Paid once per referee, on
   // their first trade only (see src/modules/referrals).
   REFERRAL_REWARD_BPS: z.coerce.number().int().nonnegative().default(500),

   // Referral abuse detection (#1241): comma-separated Stellar addresses of
   // known high-volume funders (exchange or anchor hot wallets). Wallets
   // funded by these accounts are not treated as sharing a funding source or
   // forming a sybil cluster, since many unrelated users share them.
   REFERRAL_ABUSE_FUNDER_ALLOWLIST: optionalNonEmptyString,

   // 2-of-3 admin multisig quorum for key deprecation (#882). When unset,
   // deprecation still requires two distinct valid admin signatures but no
   // allowlist is enforced (development default).
   ADMIN_MULTISIG_WALLETS: optionalNonEmptyString,

   // Key sunset watch (#931): consecutive inactive days before a key is
   // considered "near threshold" in GET /keys/sunset-watch. Keys whose
   // on-chain KeySunsetFlagged event has been processed always appear
   // regardless of this threshold.
   KEY_SUNSET_INACTIVITY_THRESHOLD_DAYS: z.coerce
      .number()
      .int()
      .positive()
      .default(30),

   // Limit-order keeper (#1279): required profit over simulated network fee,
   // in basis points.
   ORDER_KEEPER_PROFIT_MARGIN_BPS: z.coerce
      .number()
      .int()
      .nonnegative()
      .safe()
      .default(1000),

   // Key price velocity circuit breaker (#1195): a key is paused when its
   // price moves more than this percentage (either direction) against the
   // price WINDOW_SIZE trades earlier.
   KEY_PRICE_VELOCITY_THRESHOLD_PCT: z.coerce.number().positive().default(50),
   KEY_PRICE_VELOCITY_WINDOW_SIZE: z.coerce
      .number()
      .int()
      .min(1)
      .max(500)
      .default(10),

   // Key content gate config cache (#1150)
   GATE_CONFIG_CACHE_TTL_SECONDS: z.coerce
      .number()
      .int()
      .positive()
      .default(60),

   // LP key reward accrual (#1196): share of each key's trading volume, in
   // basis points, that funds its LP reward pool. The hourly accrual job
   // distributes the pool pro-rata by lp_tokens.
   LP_FEE_BPS: z.coerce.number().int().min(0).max(10_000).default(30),
   LP_REWARD_ACCRUAL_ENABLED: booleanCoerce.default(true),
   LP_REWARD_ACCRUAL_MAX_CATCHUP_EPOCHS: z.coerce
      .number()
      .int()
      .positive()
      .default(24),

   // Flash loan guard (#938): violations indexed from FlashLoanGuardTriggered
   // contract events. A wallet that reaches the threshold is alerted and,
   // when auto-suspend is on, suspended for SUSPENSION_DURATION_HOURS
   // (0 = indefinite, lifted once the violation history ages out). Violations
   // older than COOLDOWN_HOURS stop counting and are cleared by the cleanup job.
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

   // Token rescue alerts (#1271): a rescue above this amount (base units)
   // sends one alert. Unset disables alerts.
   TOKEN_RESCUE_ALERT_THRESHOLD: optionalNonEmptyString,

   // Protocol escape hatch (#1265): ledgers after a protocol pause before
   // escape redemptions open.
   PROTOCOL_ESCAPE_DELAY_LEDGERS: z.coerce
      .number()
      .int()
      .nonnegative()
      .default(17280),

   // Badge qualification thresholds (#1148)
   BADGE_WHALE_THRESHOLD_XLM: z.coerce.number().positive().default(10000),
   BADGE_HOLD_MILESTONE_DAYS: z.coerce.number().int().positive().default(365),
   BADGE_TOP_TRADER_MAX_RANK: z.coerce.number().int().positive().default(10),
   BADGE_MINT_MAX_ATTEMPTS: z.coerce.number().int().positive().default(3),

   // Vault health monitor and liquidation keeper feature flags
   VAULT_HEALTH_MONITOR_ENABLED: booleanCoerce.default(true),
   VAULT_LIQUIDATION_KEEPER_ENABLED: booleanCoerce.default(true),
});
