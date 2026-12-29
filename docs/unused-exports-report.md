# Unused Exports Report

`noUnusedLocals` and `noUnusedParameters` catch unused local values and
parameters, but TypeScript does not report exported symbols that no other file
imports.

Run the report with:

```bash
pnpm report:unused-exports
```

Use `pnpm report:unused-exports -- --json` for machine-readable output. The
report checks the TypeScript build files under `src/` and also scans test files
so exports used only by tests are not reported.

## Current snapshot

The initial report found 47 unused re-exports across 10 files. All are named
re-exports, mostly from public module index files. No unused local variables,
imports, or parameters were found when both compiler options were enabled.

```text
src/config.ts:7:4  getMissingRequiredEnvVars  (re-export)
src/config.ts:8:4  MissingRequiredEnvError  (re-export)
src/config.ts:9:4  REQUIRED_ENV_VARS  (re-export)
src/modules/badges/index.ts:6:4  BADGE_DESCRIPTIONS  (re-export)
src/modules/badges/index.ts:7:4  BADGE_TRIGGER  (re-export)
src/modules/badges/index.ts:8:4  whaleThresholdXlm  (re-export)
src/modules/badges/index.ts:9:4  holdMilestoneDays  (re-export)
src/modules/badges/index.ts:10:4  topTraderMaxRank  (re-export)
src/modules/badges/index.ts:11:4  mintMaxAttempts  (re-export)
src/modules/badges/index.ts:13:10  mintBadge  (re-export)
src/modules/badges/index.ts:13:26  BadgeMintDeps  (re-export)
src/modules/badges/index.ts:14:10  evaluateEvent  (re-export)
src/modules/badges/index.ts:14:25  processQualifyingEvent  (re-export)
src/modules/badges/index.ts:16:4  DefaultBadgeMintContractClient  (re-export)
src/modules/badges/index.ts:17:4  makeDefaultBadgeMintContractClient  (re-export)
src/modules/badges/index.ts:18:4  defaultBadgeMintContractClient  (re-export)
src/modules/badges/index.ts:19:4  BadgeMintSubmitError  (re-export)
src/modules/badges/index.ts:22:4  buildMintBadgeTransaction  (re-export)
src/modules/badges/index.ts:23:4  BadgeContractUnavailableError  (re-export)
src/modules/contracts/index.ts:1:21  contractsRouter  (re-export)
src/modules/contracts/index.ts:4:4  submitContractCall  (re-export)
src/modules/contracts/index.ts:5:4  makeDefaultSubmitClient  (re-export)
src/modules/contracts/index.ts:6:4  makeDefaultStatusClient  (re-export)
src/modules/contracts/index.ts:7:9  SubmitClient  (re-export)
src/modules/contracts/index.ts:8:9  ServiceStatusClient  (re-export)
src/modules/contracts/index.ts:9:9  ServiceDeps  (re-export)
src/modules/contracts/index.ts:12:4  ContractSubmitError  (re-export)
src/modules/contracts/index.ts:13:4  ContractConfirmationTimeoutError  (re-export)
src/modules/contracts/index.ts:16:4  CONTRACT_EVENTS  (re-export)
src/modules/contracts/index.ts:17:4  onContractEvent  (re-export)
src/modules/contracts/index.ts:18:4  emitContractTxConfirmed  (re-export)
src/modules/contracts/index.ts:19:4  emitContractTxFailed  (re-export)
src/modules/events/index.ts:7:21  eventsRouter  (re-export)
src/modules/indexer/trade-indexer.service.ts:159:4  processBundleTradeEvent  (re-export)
src/modules/indexer/trade-indexer.service.ts:160:4  processBundleTradeEvents  (re-export)
src/modules/indexer/trade-indexer.service.ts:161:4  BundleExecutedEvent  (re-export)
src/modules/indexer/trade-indexer.service.ts:162:4  BundleItem  (re-export)
src/modules/indexer/trade-indexer.service.ts:163:4  NormalizedBundleItem  (re-export)
src/modules/indexer/trade-indexer.service.ts:164:4  IndexedBundleTrade  (re-export)
src/modules/keys/key-twap-window.service.ts:9:10  TWAP_WINDOW_KEYS  (re-export)
src/modules/nonce/index.ts:9:21  nonceRouter  (re-export)
src/modules/relay/index.ts:8:21  relayRouter  (re-export)
src/modules/relay/index.ts:8:34  createRelayRouter  (re-export)
src/modules/swaps/index.ts:8:21  swapsRouter  (re-export)
src/modules/webhooks/index.ts:1:21  webhookRouter  (re-export)
src/modules/webhooks/index.ts:3:10  dispatchWebhookEvent  (re-export)
src/modules/webhooks/index.ts:4:10  verifyWebhookSignature  (re-export)
```
