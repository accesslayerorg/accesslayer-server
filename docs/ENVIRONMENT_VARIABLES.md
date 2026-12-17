# Environment Variables Reference

> **Auto-generated** — do not edit by hand.  Run `pnpm docs:env` to regenerate from `src/config/schemas/`.

## Contents

- [Application Core](#application-core)
- [Authentication](#authentication)
- [Database & Cache](#database--cache)
- [Third-Party Services](#third-party-services)
- [Stellar Network](#stellar-network)
- [On-Chain Contracts](#on-chain-contracts)
- [Protocol Economics](#protocol-economics)
- [Background Jobs](#background-jobs)

---

## Application Core

| Variable | Type | Required | Default | Description |
| -------- | ---- | -------- | ------- | ----------- |
| `PORT` | number | No | `3000` |  |
| `MODE` | `development` \| `production` \| `test` | No | `development` |  |
| `NODE_ID` | string | No | `node-local` |  |
| `BACKEND_URL` | string | Yes | — |  |
| `FRONTEND_URL` | string | Yes | — | FRONTEND_URL is required |
| `PUBLIC_SITE_URL` | string | Yes | — | PUBLIC_SITE_URL is required |
| `ENABLE_RESPONSE_TIMING` | boolean | No | `true` |  |
| `API_VERSION` | string | No | `1.0.0` |  |
| `ENABLE_API_VERSION_HEADER` | boolean | No | `true` |  |
| `ENABLE_SCHEMA_VERSION_HEADER` | boolean | No | `true` |  |
| `ENABLE_REQUEST_LOGGING` | boolean | No | `true` |  |
| `BODY_SIZE_LIMIT_DEFAULT` | string | No | `10mb` |  |
| `BODY_SIZE_LIMIT_AUTH` | string | No | — |  |
| `BODY_SIZE_LIMIT_ADMIN` | string | No | — |  |
| `BODY_SIZE_LIMIT_CREATORS` | string | No | — |  |
| `SLOW_REQUEST_THRESHOLD_MS` | number | No | `2000` |  |
| `SCRUB_EXTRA_FIELDS` | string | No | `` |  |
| `SCRUB_WALLET_HASH_SECRET` | string | No | — |  |
| `SCRUB_WALLET_SALT_ROTATION_DAYS` | number | No | `7` |  |

---

## Authentication

| Variable | Type | Required | Default | Description |
| -------- | ---- | -------- | ------- | ----------- |
| `APP_SECRET` | string | No | `accesslayer_default_development_secret_key_32_bytes_long` | APP_SECRET should be at least 32 characters |
| `JWT_SECRET` | string | No | `accesslayer_default_development_jwt_secret_key_32_bytes` | JWT_SECRET should be at least 32 characters |
| `JWT_ISSUER` | string | No | `accesslayer-server` |  |
| `JWT_EXPIRES_IN` | string | No | `15m` |  |
| `JWT_ACCESS_TOKEN_TTL_SECONDS` | number | No | `900` |  |
| `GOOGLE_CLIENT_ID` | string | Yes | — | GOOGLE_CLIENT_ID is required for Google OAuth |
| `GOOGLE_CLIENT_SECRET` | string | Yes | — | GOOGLE_CLIENT_SECRET is required for Google OAuth |
| `STELLAR_AUTH_SECRET` | string | No | — |  |
| `TRACE_ID_TRUSTED_TOKEN` | string | No | — |  |
| `INTERNAL_SERVICE_KEY` | string | No | — |  |

---

## Database & Cache

| Variable | Type | Required | Default | Description |
| -------- | ---- | -------- | ------- | ----------- |
| `DATABASE_URL` | string | Yes | — | DATABASE_URL is required in the environment variables |
| `DB_QUERY_TIMEOUT_MS` | number | No | `5000` |  |
| `DB_POOL_WAIT_WARN_MS` | number | No | `2000` |  |
| `DB_POOL_WAIT_ERROR_MS` | number | No | `5000` |  |
| `REDIS_URL` | string | No | `redis://localhost:6379` |  |
| `ENABLE_REDIS_CACHE` | boolean | No | `true` |  |

---

## Third-Party Services

| Variable | Type | Required | Default | Description |
| -------- | ---- | -------- | ------- | ----------- |
| `GMAIL_USER` | string | Yes | — |  |
| `GMAIL_APP_PASSWORD` | string | Yes | — |  |
| `CLOUDINARY_CLOUD_NAME` | string | Yes | — | CLOUDINARY_CLOUD_NAME is required for image uploads |
| `CLOUDINARY_API_KEY` | string | Yes | — | CLOUDINARY_API_KEY is required for image uploads |
| `CLOUDINARY_API_SECRET` | string | Yes | — | CLOUDINARY_API_SECRET is required for image uploads |
| `PAYSTACK_SECRET_KEY` | string | Yes | — | PAYSTACK_SECRET_KEY is required for payment processing |
| `PAYSTACK_PUBLIC_KEY` | string | No | — |  |
| `VAPID_PUBLIC_KEY` | string | No | — |  |
| `VAPID_PRIVATE_KEY` | string | No | — |  |
| `VAPID_SUBJECT` | string | No | — |  |
| `PINATA_GATEWAY_URL` | string | No | `https://gateway.pinata.cloud/ipfs` |  |

---

## Stellar Network

| Variable | Type | Required | Default | Description |
| -------- | ---- | -------- | ------- | ----------- |
| `STELLAR_NETWORK` | `testnet` \| `mainnet` | No | `testnet` |  |
| `STELLAR_HORIZON_URL` | string | No | `https://horizon-testnet.stellar.org` |  |
| `STELLAR_SOROBAN_RPC_URL` | string | No | `https://soroban-testnet.stellar.org` |  |
| `SOROBAN_RPC_URLS` | string | No | — |  |
| `RPC_POOL_PROBE_INTERVAL_MS` | number | No | `15000` |  |
| `RPC_POOL_COOLDOWN_MS` | number | No | `60000` |  |
| `RPC_POOL_MAX_LEDGER_LAG` | number | No | `5` |  |
| `RPC_POOL_ERROR_RATE_THRESHOLD` | number | No | `0.5` |  |
| `RPC_POOL_MIN_SAMPLES_FOR_ERROR_RATE` | number | No | `5` |  |
| `RPC_POOL_HEDGE_DELAY_MS` | number | No | `750` |  |
| `SOROBAN_SUBMIT_MAX_ATTEMPTS` | number | No | `3` |  |
| `SOROBAN_SUBMIT_BASE_DELAY_MS` | number | No | `1000` |  |
| `SOROBAN_SUBMIT_MAX_DELAY_MS` | number | No | `15000` |  |
| `SOROBAN_POLL_INTERVAL_MS` | number | No | `5000` |  |
| `SOROBAN_POLL_TIMEOUT_MS` | number | No | `120000` |  |

---

## On-Chain Contracts

| Variable | Type | Required | Default | Description |
| -------- | ---- | -------- | ------- | ----------- |
| `CIRCUIT_BREAKER_CONTRACT_ID` | string | No | — |  |
| `CIRCUIT_BREAKER_CONFIG_CACHE_TTL_SECONDS` | number | No | `300` |  |
| `KEY_PRICE_VELOCITY_THRESHOLD_PCT` | number | No | `50` |  |
| `KEY_PRICE_VELOCITY_WINDOW_SIZE` | number | No | `10` |  |
| `GATE_CONFIG_CACHE_TTL_SECONDS` | number | No | `60` |  |
| `DYNAMIC_FEE_CONTRACT_ID` | string | No | — |  |
| `NONCE_REGISTRY_CONTRACT_ID` | string | No | — |  |
| `NONCE_CACHE_TTL_SECONDS` | number | No | `30` |  |
| `LP_CONTRACT_ID` | string | No | — |  |
| `LP_FEE_BPS` | number | No | `30` |  |
| `LP_REWARD_ACCRUAL_ENABLED` | boolean | No | `true` |  |
| `LP_REWARD_ACCRUAL_MAX_CATCHUP_EPOCHS` | number | No | `24` |  |
| `STAKING_CONTRACT_ID` | string | No | — |  |
| `ISSUER_REPUTATION_CONTRACT_ID` | string | No | — |  |
| `INVOICE_TRANSFER_CONTRACT_ID` | string | No | — |  |
| `INVOICE_MARKET_CONTRACT_ID` | string | No | — |  |
| `INVOICE_MARKET_ABI` | string | No | — |  |
| `INVOICE_FRAUD_CONTRACT_ID` | string | No | — |  |
| `INVOICE_TIMELOCK_CONTRACT_ID` | string | No | — |  |
| `PORTFOLIO_HEALTH_CONTRACT_ID` | string | No | — |  |
| `ORDER_KEEPER_PROFIT_MARGIN_BPS` | number | No | `1000` |  |
| `BADGE_CONTRACT_ID` | string | No | — |  |
| `BADGE_MINTER_SECRET` | string | No | — |  |
| `BADGE_WHALE_THRESHOLD_XLM` | number | No | `10000` |  |
| `BADGE_HOLD_MILESTONE_DAYS` | number | No | `365` |  |
| `BADGE_TOP_TRADER_MAX_RANK` | number | No | `10` |  |
| `BADGE_MINT_MAX_ATTEMPTS` | number | No | `3` |  |
| `VAULT_HEALTH_MONITOR_ENABLED` | boolean | No | `true` |  |
| `VAULT_LIQUIDATION_KEEPER_ENABLED` | boolean | No | `true` |  |
| `VAULT_LENDING_CONTRACT_ID` | string | No | — |  |
| `LIQUIDATION_KEEPER_SECRET` | string | No | — |  |
| `METADATA_STALENESS_THRESHOLD_MS` | number | No | `600000` |  |
| `CIRCUIT_BREAKER_FAILURE_THRESHOLD` | number | No | `5` |  |
| `CIRCUIT_BREAKER_RATE_THRESHOLD` | number | No | `50` |  |
| `CIRCUIT_BREAKER_COOLDOWN_SECONDS` | number | No | `30` |  |
| `CIRCUIT_BREAKER_WINDOW_SECONDS` | number | No | `60` |  |
| `CIRCUIT_BREAKER_SOROBAN_RPC_FAILURE_THRESHOLD` | number | No | — |  |
| `CIRCUIT_BREAKER_SOROBAN_RPC_RATE_THRESHOLD` | number | No | — |  |
| `CIRCUIT_BREAKER_SOROBAN_RPC_COOLDOWN_SECONDS` | number | No | — |  |
| `CIRCUIT_BREAKER_SOROBAN_RPC_WINDOW_SECONDS` | number | No | — |  |
| `CIRCUIT_BREAKER_HORIZON_FAILURE_THRESHOLD` | number | No | — |  |
| `CIRCUIT_BREAKER_HORIZON_RATE_THRESHOLD` | number | No | — |  |
| `CIRCUIT_BREAKER_HORIZON_COOLDOWN_SECONDS` | number | No | — |  |
| `CIRCUIT_BREAKER_HORIZON_WINDOW_SECONDS` | number | No | — |  |
| `CIRCUIT_BREAKER_REDIS_FAILURE_THRESHOLD` | number | No | — |  |
| `CIRCUIT_BREAKER_REDIS_RATE_THRESHOLD` | number | No | — |  |
| `CIRCUIT_BREAKER_REDIS_COOLDOWN_SECONDS` | number | No | — |  |
| `CIRCUIT_BREAKER_REDIS_WINDOW_SECONDS` | number | No | — |  |
| `CIRCUIT_BREAKER_DATABASE_FAILURE_THRESHOLD` | number | No | — |  |
| `CIRCUIT_BREAKER_DATABASE_RATE_THRESHOLD` | number | No | — |  |
| `CIRCUIT_BREAKER_DATABASE_COOLDOWN_SECONDS` | number | No | — |  |
| `CIRCUIT_BREAKER_DATABASE_WINDOW_SECONDS` | number | No | — |  |

---

## Protocol Economics

| Variable | Type | Required | Default | Description |
| -------- | ---- | -------- | ------- | ----------- |
| `LOCKUP_DURATION_SECONDS` | number | No | `0` |  |
| `STAKING_LOCK_PERIOD_OPTIONS` | string | No | `flexible=0,30d=2592000,90d=7776000,180d=15552000,365d=31536000` |  |
| `REVENUE_DISTRIBUTION_CYCLE_DAYS` | number | No | `7` |  |
| `REFERRAL_REWARD_BPS` | number | No | `500` |  |
| `REFERRAL_ABUSE_FUNDER_ALLOWLIST` | string | No | — |  |
| `ADMIN_MULTISIG_WALLETS` | string | No | — |  |
| `FLASH_LOAN_VIOLATION_THRESHOLD` | number | No | `3` |  |
| `FLASH_LOAN_AUTO_SUSPEND_ENABLED` | boolean | No | `true` |  |
| `FLASH_LOAN_VIOLATION_COOLDOWN_HOURS` | number | No | `24` |  |
| `FLASH_LOAN_SUSPENSION_DURATION_HOURS` | number | No | `0` |  |
| `FLASH_LOAN_CLEANUP_ENABLED` | boolean | No | `true` |  |
| `FLASH_LOAN_CLEANUP_INTERVAL_MINUTES` | number | No | `60` |  |
| `TOKEN_RESCUE_ALERT_THRESHOLD` | string | No | — |  |
| `PROTOCOL_ESCAPE_DELAY_LEDGERS` | number | No | `17280` |  |

---

## Background Jobs

| Variable | Type | Required | Default | Description |
| -------- | ---- | -------- | ------- | ----------- |
| `INDEXER_JITTER_FACTOR` | number | No | `0.1` |  |
| `BACKGROUND_JOB_LOCK_TTL_MS` | number | No | `300000` |  |
| `SLOW_QUERY_THRESHOLD_MS` | number | No | `500` |  |
| `CREATOR_LIST_SLOW_QUERY_THRESHOLD_MS` | number | No | `500` |  |
| `INDEXER_CURSOR_STALE_AGE_WARNING_MS` | number | No | `300000` |  |
| `INDEXER_HEARTBEAT_STALE_THRESHOLD_MS` | number | No | `300000` |  |
| `ENABLE_INDEXER_DEDUPE` | boolean | No | `true` |  |
| `ENABLE_INDEXER_DLQ` | boolean | No | `true` |  |
| `ENABLE_INDEXER_CURSOR_STALENESS_WARNING` | boolean | No | `true` |  |
| `LEADERBOARD_VOLUME_WINDOW_DAYS` | number | No | `7` |  |
| `LEADERBOARD_VOLUME_CACHE_TTL_SECONDS` | number | No | `300` |  |
| `KEY_SUNSET_INACTIVITY_THRESHOLD_DAYS` | number | No | `30` |  |
| `WEBHOOK_MAX_PER_CREATOR` | number | No | `5` |  |
| `WEBHOOK_RETRY_MAX_ATTEMPTS` | number | No | `3` |  |
| `WEBHOOK_RETRY_BASE_DELAY_MS` | number | No | `1000` |  |
| `HORIZON_WEBHOOK_SECRET` | string | No | — |  |
| `SSE_HEARTBEAT_INTERVAL_MS` | number | No | `15000` |  |
| `SSE_QUEUE_CAPACITY` | number | No | `1000` |  |
| `SSE_QUEUE_FULL_TIMEOUT_MS` | number | No | `5000` |  |
| `SSE_REPLAY_MAX_EVENTS` | number | No | `100` |  |
| `SSE_MAX_CONNECTIONS_PER_WALLET` | number | No | `10` |  |
| `SSE_SUBSCRIPTION_TTL_MS` | number | No | `300000` |  |
| `SSE_MAX_SUBSCRIPTIONS_PER_WALLET` | number | No | `10` |  |
| `SSE_THROTTLE_DURATION_MS` | number | No | `1000` |  |
| `ORACLE_STALENESS_THRESHOLD_MS` | number | No | `300000` |  |
| `ORACLE_CACHE_TTL_MS` | number | No | `30000` |  |
| `OWNERSHIP_SNAPSHOT_TABLE_NAME` | string | No | `creator_ownership_snapshots` |  |
| `OWNERSHIP_SNAPSHOT_CLEANUP_DRY_RUN` | boolean | No | `true` |  |
| `OWNERSHIP_SNAPSHOT_RETENTION_DAYS` | number | No | `30` |  |
| `OWNERSHIP_SNAPSHOT_CLEANUP_ENABLED` | boolean | No | `false` |  |
| `OWNERSHIP_SNAPSHOT_CLEANUP_INTERVAL_MINUTES` | number | No | `60` |  |
| `PRICE_HISTORY_RETENTION_DAYS` | number | No | `30` |  |
| `PRICE_HISTORY_CLEANUP_ENABLED` | boolean | No | `true` |  |
| `PRICE_HISTORY_CLEANUP_INTERVAL_MINUTES` | number | No | `60` |  |
| `SESSION_ACTIVITY_LOGGING_ENABLED` | boolean | No | `true` |  |
| `SESSION_ACTIVITY_RETENTION_DAYS` | number | No | `30` |  |
| `SESSION_ACTIVITY_CLEANUP_ENABLED` | boolean | No | `true` |  |
| `SESSION_ACTIVITY_CLEANUP_INTERVAL_MINUTES` | number | No | `60` |  |
| `RETENTION_WORKER_ENABLED` | boolean | No | `true` |  |
| `RETENTION_DRY_RUN` | boolean | No | `true` |  |
| `PARTITION_MANAGER_ENABLED` | boolean | No | `true` |  |
| `PARTITION_RETENTION_MONTHS` | number | No | `12` |  |
| `PARTITION_PRECREATE_MONTHS` | number | No | `3` |  |
| `SESSION_ANOMALY_RATE_WINDOW_MINUTES` | number | No | `5` |  |
| `SESSION_ANOMALY_RATE_THRESHOLD` | number | No | `120` |  |
| `SESSION_ANOMALY_UNUSUAL_HOUR_START` | number | No | `1` |  |
| `SESSION_ANOMALY_UNUSUAL_HOUR_END` | number | No | `5` |  |
| `DETECT_PRICE_MOVEMENTS_ENABLED` | boolean | No | `true` |  |
| `DETECT_PRICE_MOVEMENTS_INTERVAL_MINUTES` | number | No | `5` |  |
| `TWAP_COMPUTATION_ENABLED` | boolean | No | `true` |  |
| `TWAP_COMPUTATION_INTERVAL_MINUTES` | number | No | `5` |  |
| `TWAP_MIN_OBSERVATIONS` | number | No | `3` |  |
| `GOVERNANCE_SYNC_ENABLED` | boolean | No | `false` |  |
| `GOVERNANCE_SYNC_INTERVAL_MINUTES` | number | No | `5` |  |
| `CAMPAIGN_CRON_ENABLED` | boolean | No | `true` |  |
| `CAMPAIGN_EVALUATION_INTERVAL_HOURS` | number | No | `24` |  |
| `CAMPAIGN_END_CHECK_INTERVAL_MINUTES` | number | No | `60` |  |
| `CAMPAIGN_QUALIFICATION_BATCH_SIZE` | number | No | `100` |  |
| `CAMPAIGN_QUALIFICATION_CONCURRENCY` | number | No | `5` |  |
| `QUERY_COST_BUDGET` | number | No | `200` |  |
| `QUERY_COST_WINDOW_MS` | number | No | `60000` |  |
| `QUERY_COST_MAP_JSON` | string | No | — |  |
| `QUERY_COST_ADMIN_WALLETS` | string | No | — |  |
| `MODERATOR_WALLETS` | string | No | — |  |
