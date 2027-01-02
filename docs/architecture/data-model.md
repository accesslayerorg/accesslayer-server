# Prisma data model reference

Generated from [prisma/schema](../../prisma/schema). Run `pnpm docs:data-model` to regenerate.

<!-- Schema SHA-256: 6df5206f19bc725ccfc8e5046fb69243c6a32cc28e20a91e420c83aedad4182a -->
<!-- Schema SHA-256: f97b0f0195bffa622e07e49f78a3b574042e35f19a4141f963f724150e9d9ba9 -->
<!-- Schema SHA-256: f8921876b36e8901d4b7e561ac0aa9b183b55ace0aa7627d575ec8c9c3a9d65f -->

## Domains

- [account-lifecycle.prisma](#account-lifecycleprisma)
- [acl.prisma](#aclprisma)
- [activity.prisma](#activityprisma)
- [admin-impersonation.prisma](#admin-impersonationprisma)
- [airdrop.prisma](#airdropprisma)
- [alert.prisma](#alertprisma)
- [ambassador.prisma](#ambassadorprisma)
- [announcement.prisma](#announcementprisma)
- [atomic-swap.prisma](#atomic-swapprisma)
- [auction.prisma](#auctionprisma)
- [audit.prisma](#auditprisma)
- [auto-invest.prisma](#auto-investprisma)
- [backfill.prisma](#backfillprisma)
- [badge-mint.prisma](#badge-mintprisma)
- [balance-checkpoint.prisma](#balance-checkpointprisma)
- [bounty.prisma](#bountyprisma)
- [broadcast.prisma](#broadcastprisma)
- [bundle-trade.prisma](#bundle-tradeprisma)
- [buyback.prisma](#buybackprisma)
- [callback-transfer.prisma](#callback-transferprisma)
- [campaign.prisma](#campaignprisma)
- [circuit-breaker.prisma](#circuit-breakerprisma)
- [comment.prisma](#commentprisma)
- [community-poll.prisma](#community-pollprisma)
- [contract-transaction.prisma](#contract-transactionprisma)
- [contract-upgrade.prisma](#contract-upgradeprisma)
- [conviction.prisma](#convictionprisma)
- [creator-verification.prisma](#creator-verificationprisma)
- [creator.prisma](#creatorprisma)
- [curve-update.prisma](#curve-updateprisma)
- [dca.prisma](#dcaprisma)
- [disclosure.prisma](#disclosureprisma)
- [dividend.prisma](#dividendprisma)
- [dutch-auction.prisma](#dutch-auctionprisma)
- [early-incentive.prisma](#early-incentiveprisma)
- [email-queue.prisma](#email-queueprisma)
- [embed.prisma](#embedprisma)
- [escrow-orders.prisma](#escrow-ordersprisma)
- [factory.prisma](#factoryprisma)
- [feature-flags.prisma](#feature-flagsprisma)
- [fee-schedule.prisma](#fee-scheduleprisma)
- [flash-loan-guard.prisma](#flash-loan-guardprisma)
- [follow.prisma](#followprisma)
- [follower.prisma](#followerprisma)
- [freeze.prisma](#freezeprisma)
- [governance-delegation.prisma](#governance-delegationprisma)
- [governance.prisma](#governanceprisma)
- [holding-snapshot.prisma](#holding-snapshotprisma)
- [indexer.prisma](#indexerprisma)
- [invoice-protocol.prisma](#invoice-protocolprisma)
- [invoice.prisma](#invoiceprisma)
- [issuer-verification.prisma](#issuer-verificationprisma)
- [key-allowlist.prisma](#key-allowlistprisma)
- [key-bundle.prisma](#key-bundleprisma)
- [key-collaboration.prisma](#key-collaborationprisma)
- [key-depth.prisma](#key-depthprisma)
- [key-export.prisma](#key-exportprisma)
- [key-fee-history.prisma](#key-fee-historyprisma)
- [key-fee-tier.prisma](#key-fee-tierprisma)
- [key-launch-auction.prisma](#key-launch-auctionprisma)
- [key-leaderboard.prisma](#key-leaderboardprisma)
- [key-lp-rewards.prisma](#key-lp-rewardsprisma)
- [key-metadata.prisma](#key-metadataprisma)
- [key-post-reaction.prisma](#key-post-reactionprisma)
- [key-price-snapshot.prisma](#key-price-snapshotprisma)
- [key-registration.prisma](#key-registrationprisma)
- [key-report.prisma](#key-reportprisma)
- [key-retirement.prisma](#key-retirementprisma)
- [key-snapshot.prisma](#key-snapshotprisma)
- [kyc.prisma](#kycprisma)
- [launch-cap.prisma](#launch-capprisma)
- [launch-window.prisma](#launch-windowprisma)
- [ledger.prisma](#ledgerprisma)
- [lending-vault.prisma](#lending-vaultprisma)
- [limit-order.prisma](#limit-orderprisma)
- [liquidity.prisma](#liquidityprisma)
- [lp-allocation.prisma](#lp-allocationprisma)
- [marketplace.prisma](#marketplaceprisma)
- [merkle.prisma](#merkleprisma)
- [milestone-claim.prisma](#milestone-claimprisma)
- [multisig.prisma](#multisigprisma)
- [oracle.prisma](#oracleprisma)
- [ownership.prisma](#ownershipprisma)
- [pass-event.prisma](#pass-eventprisma)
- [passkey-wallet.prisma](#passkey-walletprisma)
- [payment-asset.prisma](#payment-assetprisma)
- [pol.prisma](#polprisma)
- [price-ceiling.prisma](#price-ceilingprisma)
- [price-history.prisma](#price-historyprisma)
- [price-snapshot.prisma](#price-snapshotprisma)
- [price-velocity-breaker.prisma](#price-velocity-breakerprisma)
- [protocol-config.prisma](#protocol-configprisma)
- [protocol-escape.prisma](#protocol-escapeprisma)
- [protocol-fee-history.prisma](#protocol-fee-historyprisma)
- [push-subscription.prisma](#push-subscriptionprisma)
- [qa.prisma](#qaprisma)
- [referral.prisma](#referralprisma)
- [reputation.prisma](#reputationprisma)
- [retention.prisma](#retentionprisma)
- [revenue.prisma](#revenueprisma)
- [roadmap.prisma](#roadmapprisma)
- [scheduled-transfer.prisma](#scheduled-transferprisma)
- [schema.prisma](#schemaprisma)
- [screener.prisma](#screenerprisma)
- [sell-block.prisma](#sell-blockprisma)
- [session-activity.prisma](#session-activityprisma)
- [social-metadata.prisma](#social-metadataprisma)
- [social-recovery.prisma](#social-recoveryprisma)
- [spotlight-bids.prisma](#spotlight-bidsprisma)
- [spotlight.prisma](#spotlightprisma)
- [staking-epoch.prisma](#staking-epochprisma)
- [staking.prisma](#stakingprisma)
- [status.prisma](#statusprisma)
- [support-ticket.prisma](#support-ticketprisma)
- [tip-content.prisma](#tip-contentprisma)
- [token-rescue.prisma](#token-rescueprisma)
- [trade-hourly-stat.prisma](#trade-hourly-statprisma)
- [trade-note.prisma](#trade-noteprisma)
- [trade.prisma](#tradeprisma)
- [treasury.prisma](#treasuryprisma)
- [trigger-groups.prisma](#trigger-groupsprisma)
- [twap-snapshot.prisma](#twap-snapshotprisma)
- [user.prisma](#userprisma)
- [vault.prisma](#vaultprisma)
- [vesting.prisma](#vestingprisma)
- [volume-discount.prisma](#volume-discountprisma)
- [wallet.prisma](#walletprisma)
- [watchlist.prisma](#watchlistprisma)
- [webhook.prisma](#webhookprisma)
- [whitelist.prisma](#whitelistprisma)

## account-lifecycle.prisma

[Schema source](../../prisma/schema/account-lifecycle.prisma)

### DataExportJob

A user's request for a JSON archive of their personal data. The lifecycle worker builds the archive; it is served through a signed link until `expiresAt`, after which the archive is discarded.

| Field | Type | Attributes | Description |
| --- | --- | --- | --- |
| `id` | `String` | `@id @default(cuid())` |  |
| `userId` | `String` |  |  |
| `status` | `String` | `@default("queued")` | "queued" &#124; "processing" &#124; "completed" &#124; "failed" &#124; "expired" |
| `archive` | `Json?` |  |  |
| `error` | `String?` |  |  |
| `requestedAt` | `DateTime` | `@default(now())` |  |
| `completedAt` | `DateTime?` |  |  |
| `expiresAt` | `DateTime?` |  | Download link expiry, set when the archive is completed. |
| `createdAt` | `DateTime` | `@default(now())` |  |
| `updatedAt` | `DateTime` | `@updatedAt` |  |

**Model attributes**

- `@@index([userId, createdAt])`
- `@@index([status, createdAt])`
- `@@map("data_export_jobs")`

### DeletionRequest

A request to delete an account. Deletion is held for a 14-day grace period and can be cancelled until `scheduledFor`. The worker then anonymizes the account. `pseudonymId` replaces the user's identity in retained records.

| Field | Type | Attributes | Description |
| --- | --- | --- | --- |
| `id` | `String` | `@id @default(cuid())` |  |
| `userId` | `String` |  |  |
| `status` | `String` | `@default("pending")` | "pending" &#124; "processing" &#124; "completed" &#124; "cancelled" |
| `pseudonymId` | `String` | `@unique` |  |
| `scheduledFor` | `DateTime` |  |  |
| `cancelledAt` | `DateTime?` |  |  |
| `completedAt` | `DateTime?` |  |  |
| `error` | `String?` |  | Last processing error, kept so a failed run can be diagnosed. |
| `requestedAt` | `DateTime` | `@default(now())` |  |
| `createdAt` | `DateTime` | `@default(now())` |  |
| `updatedAt` | `DateTime` | `@updatedAt` |  |

**Model attributes**

- `@@index([userId, status])`
- `@@index([status, scheduledFor])`
- `@@map("deletion_requests")`

## acl.prisma

[Schema source](../../prisma/schema/acl.prisma)

### AclWhitelist

One row per whitelisted external contract, with the set of functions it is permitted to call. `contractAddress` is unique — a contract is either whitelisted (one row) or not.  Whitelisting and revoking are recorded as `pending` / `removing` until the corresponding contract call is submitted and confirmed; `txHash` is filled in once it lands.

| Field | Type | Attributes | Description |
| --- | --- | --- | --- |
| `id` | `String` | `@id @default(cuid())` |  |
| `contractAddress` | `String` | `@unique` |  |
| `permittedFunctions` | `String[]` |  |  |
| `addedBy` | `String` |  |  |
| `status` | `String` | `@default("pending")` | pending &#124; confirmed &#124; removing |
| `txHash` | `String?` |  |  |
| `createdAt` | `DateTime` | `@default(now())` |  |
| `updatedAt` | `DateTime` | `@updatedAt` |  |

**Model attributes**

- `@@index([createdAt])`
- `@@map("acl_whitelist")`

### AclEvent

Append-only audit trail of ACL whitelist add/remove events, independent of the current AclWhitelist rows so history survives removal. Powers GET /admin/acl/history.

| Field | Type | Attributes | Description |
| --- | --- | --- | --- |
| `id` | `String` | `@id @default(cuid())` |  |
| `eventType` | `String` |  | "added" &#124; "removed" |
| `contractAddress` | `String` |  |  |
| `permittedFunctions` | `String[]` |  |  |
| `actor` | `String` |  |  |
| `signers` | `String[]` |  |  |
| `createdAt` | `DateTime` | `@default(now())` |  |

**Model attributes**

- `@@index([contractAddress])`
- `@@index([createdAt])`
- `@@map("acl_events")`

## activity.prisma

[Schema source](../../prisma/schema/activity.prisma)

### Activity

| Field | Type | Attributes | Description |
| --- | --- | --- | --- |
| `id` | `String` | `@id @default(cuid())` |  |
| `type` | `ActivityType` |  |  |
| `actor` | `String` |  | Actor who performed the action (wallet address or user ID) |
| `creatorId` | `String?` |  | Optional creator associated with this activity |
| `target` | `String?` |  | Optional target of the activity (e.g., target wallet address) |
| `payload` | `Json` |  | Payload for event-specific data (e.g., price, amount, previous values) |
| `createdAt` | `DateTime` | `@default(now())` |  |

**Model attributes**

- `@@index([creatorId])`
- `@@index([actor])`
- `@@index([type])`

### ActivityLog

| Field | Type | Attributes | Description |
| --- | --- | --- | --- |
| `id` | `String` | `@id @default(cuid())` |  |
| `type` | `String` |  | buy, sell, transfer_in, transfer_out, burn, dividend |
| `actor` | `String` |  | wallet address |
| `keyId` | `String?` |  |  |
| `creatorName` | `String?` |  |  |
| `amount` | `Decimal?` | `@default(0)` |  |
| `target` | `String?` |  |  |
| `txHash` | `String?` |  |  |
| `payload` | `Json?` |  |  |
| `timestamp` | `DateTime` | `@default(now())` |  |
| `createdAt` | `DateTime` | `@default(now())` |  |

**Model attributes**

- `@@unique([txHash, actor, type])`
- `@@index([actor])`
- `@@index([keyId])`
- `@@index([type])`
- `@@index([timestamp(sort: Desc)])`
- `@@map("activity_log")`

## admin-impersonation.prisma

[Schema source](../../prisma/schema/admin-impersonation.prisma)

### ImpersonationSession

Read-only admin impersonation sessions (#1342). A row is created when support staff start a "view as" session for a target wallet. The impersonation JWT carries the row id as its `impersonation` claim, and every request is checked against this table so that ending a session takes effect immediately instead of waiting for token expiry.

| Field | Type | Attributes | Description |
| --- | --- | --- | --- |
| `id` | `String` | `@id @default(cuid())` |  |
| `adminId` | `String` |  | Admin identity from the admin JWT (adminId / sub claim) |
| `targetUserId` | `String` |  | Target user and wallet the session reads on behalf of |
| `targetWallet` | `String` |  |  |
| `reason` | `String` |  | Mandatory justification recorded with the start event |
| `expiresAt` | `DateTime` |  |  |
| `endedAt` | `DateTime?` |  |  |
| `endReason` | `String?` |  | "ADMIN_ENDED" &#124; "EXPIRED" |
| `requestCount` | `Int` | `@default(0)` | Number of requests served under this session |
| `createdAt` | `DateTime` | `@default(now())` |  |

**Model attributes**

- `@@index([adminId, createdAt])`
- `@@index([targetWallet])`

## airdrop.prisma

[Schema source](../../prisma/schema/airdrop.prisma)

### Airdrop

Creator-signed allocation tree for a Merkle airdrop (#1278).

| Field | Type | Attributes | Description |
| --- | --- | --- | --- |
| `id` | `String` | `@id @default(cuid())` |  |
| `keyId` | `String` |  |  |
| `creator` | `String` |  |  |
| `root` | `String` |  |  |
| `createdAt` | `DateTime` | `@default(now())` |  |
| `leaves` | [`AirdropLeaf[]`](#airdropleaf) |  |  |

**Model attributes**

- `@@unique([keyId, root])`
- `@@index([keyId, createdAt])`
- `@@map("airdrops")`

### AirdropLeaf

| Field | Type | Attributes | Description |
| --- | --- | --- | --- |
| `id` | `String` | `@id @default(cuid())` |  |
| `airdropId` | `String` |  |  |
| `address` | `String` |  |  |
| `amount` | `Decimal` | `@db.Decimal(39, 0)` | Positive i128 amount in the contract's smallest units. |
| `index` | `Int` |  |  |
| `proof` | `Json` |  |  |
| `claimedAt` | `DateTime?` |  |  |
| `claimedLedger` | `Int?` |  |  |
| `claimedTxHash` | `String?` |  |  |
| `claimedEventIndex` | `Int?` |  |  |
| `airdrop` | [`Airdrop`](#airdrop) | `@relation(fields: [airdropId], references: [id], onDelete: Cascade)` |  |

**Model attributes**

- `@@unique([airdropId, address])`
- `@@unique([airdropId, index])`
- `@@unique([claimedTxHash, claimedEventIndex])`
- `@@index([airdropId, claimedAt])`
- `@@map("airdrop_leaves")`

## alert.prisma

[Schema source](../../prisma/schema/alert.prisma)

### PriceAlert

| Field | Type | Attributes | Description |
| --- | --- | --- | --- |
| `id` | `String` | `@id @default(cuid())` |  |
| `creatorId` | `String` |  |  |
| `walletAddress` | `String` |  |  |
| `targetPrice` | `Decimal` |  |  |
| `direction` | `String` |  | "above" &#124; "below" |
| `callbackUrl` | `String?` |  | optional since #1012 |
| `isActive` | `Boolean` | `@default(true)` |  |
| `triggeredAt` | `DateTime?` |  |  |
| `triggeredPrice` | `Decimal?` | `@db.Decimal(20, 7)` |  |
| `createdAt` | `DateTime` | `@default(now())` |  |

**Model attributes**

- `@@index([creatorId])`
- `@@index([walletAddress])`

## ambassador.prisma

[Schema source](../../prisma/schema/ambassador.prisma)

### ReferralClick

| Field | Type | Attributes | Description |
| --- | --- | --- | --- |
| `id` | `String` | `@id @default(cuid())` |  |
| `referrerWallet` | `String` |  |  |
| `referralCode` | `String` |  |  |
| `cookieId` | `String` |  |  |
| `utmSource` | `String?` |  |  |
| `utmMedium` | `String?` |  |  |
| `utmCampaign` | `String?` |  |  |
| `utmTerm` | `String?` |  |  |
| `utmContent` | `String?` |  |  |
| `clickedAt` | `DateTime` | `@default(now())` |  |

**Model attributes**

- `@@index([cookieId, clickedAt(sort: Desc)])`
- `@@index([referrerWallet, clickedAt(sort: Desc)])`
- `@@index([referralCode])`
- `@@map("referral_clicks")`

### ReferralAttribution

| Field | Type | Attributes | Description |
| --- | --- | --- | --- |
| `id` | `String` | `@id @default(cuid())` |  |
| `refereeWallet` | `String` | `@unique` |  |
| `referrerWallet` | `String` |  |  |
| `clickId` | `String?` |  |  |
| `cookieId` | `String?` |  |  |
| `referralCode` | `String?` |  |  |
| `attributedAt` | `DateTime` | `@default(now())` |  |
| `firstTradeAt` | `DateTime?` |  |  |
| `tradeCount` | `Int` | `@default(0)` |  |
| `totalVolume` | `Decimal` | `@default(0) @db.Decimal(20, 7)` |  |
| `isHeld` | `Boolean` | `@default(false)` |  |
| `createdAt` | `DateTime` | `@default(now())` |  |
| `updatedAt` | `DateTime` | `@updatedAt` |  |

**Model attributes**

- `@@index([referrerWallet, attributedAt])`
- `@@index([referrerWallet, firstTradeAt])`
- `@@map("referral_attributions")`

### AmbassadorPayout

| Field | Type | Attributes | Description |
| --- | --- | --- | --- |
| `id` | `String` | `@id @default(cuid())` |  |
| `ambassadorWallet` | `String` |  |  |
| `payoutDate` | `DateTime` | `@db.Date` |  |
| `tier` | `Int` |  |  |
| `tierShare` | `Float` |  |  |
| `activeTraders` | `Int` | `@default(0)` |  |
| `totalFees` | `Decimal` | `@db.Decimal(20, 7)` |  |
| `accruedAmount` | `Decimal` | `@db.Decimal(20, 7)` |  |
| `status` | `String` | `@default("accrued")` |  |
| `createdAt` | `DateTime` | `@default(now())` |  |
| `updatedAt` | `DateTime` | `@updatedAt` |  |

**Model attributes**

- `@@unique([ambassadorWallet, payoutDate])`
- `@@index([ambassadorWallet, payoutDate(sort: Desc)])`
- `@@map("ambassador_payouts")`

## announcement.prisma

[Schema source](../../prisma/schema/announcement.prisma)

### Announcement

| Field | Type | Attributes | Description |
| --- | --- | --- | --- |
| `id` | `String` | `@id @default(cuid())` |  |
| `keyId` | `String` |  |  |
| `content` | `String` |  |  |
| `scheduledAt` | `DateTime?` |  |  |
| `status` | `AnnouncementStatus` | `@default(draft)` |  |
| `publishedAt` | `DateTime?` |  |  |
| `createdAt` | `DateTime` | `@default(now())` |  |
| `updatedAt` | `DateTime` | `@updatedAt` |  |
| `creator` | [`CreatorProfile?`](#creatorprofile) | `@relation(fields: [keyId], references: [id], onDelete: Cascade)` |  |

**Model attributes**

- `@@index([keyId, status])`
- `@@index([status, scheduledAt])`
- `@@map("announcements")`

## atomic-swap.prisma

[Schema source](../../prisma/schema/atomic-swap.prisma)

### AtomicSwap

| Field | Type | Attributes | Description |
| --- | --- | --- | --- |
| `id` | `String` | `@id @default(cuid())` |  |
| `swapId` | `String` | `@unique @map("swap_id")` |  |
| `proposer` | `String` | `@map("proposer")` |  |
| `counterparty` | `String` | `@map("counterparty")` |  |
| `offeredKey` | `String` | `@map("offered_key")` |  |
| `offeredAmount` | `String` | `@map("offered_amount")` |  |
| `requestedKey` | `String` | `@map("requested_key")` |  |
| `requestedAmount` | `String` | `@map("requested_amount")` |  |
| `status` | `String` | `@default("pending")` | pending &#124; executed &#124; cancelled &#124; expired |
| `expiresAt` | `DateTime` | `@map("expires_at")` |  |
| `proposedAt` | `DateTime` | `@default(now()) @map("proposed_at")` |  |
| `executedAt` | `DateTime?` | `@map("executed_at")` |  |
| `cancelledAt` | `DateTime?` | `@map("cancelled_at")` |  |
| `ledger` | `Int` |  |  |
| `txHash` | `String` | `@map("tx_hash")` |  |
| `createdAt` | `DateTime` | `@default(now()) @map("created_at")` |  |
| `updatedAt` | `DateTime` | `@updatedAt @map("updated_at")` |  |

**Model attributes**

- `@@index([proposer])`
- `@@index([counterparty])`
- `@@index([status])`
- `@@index([expiresAt])`
- `@@index([proposer, status])`
- `@@index([counterparty, status])`
- `@@map("atomic_swaps")`

## auction.prisma

[Schema source](../../prisma/schema/auction.prisma)

### Auction

| Field | Type | Attributes | Description |
| --- | --- | --- | --- |
| `id` | `String` | `@id @default(cuid())` |  |
| `keyId` | `String` |  |  |
| `status` | `String` | `@default("OPEN")` | OPEN &#124; CLOSED |
| `minimumBid` | `Decimal` | `@db.Decimal(20, 7)` |  |
| `minimumIncrement` | `Decimal` | `@db.Decimal(20, 7)` |  |
| `currentBid` | `Decimal?` | `@db.Decimal(20, 7)` |  |
| `currentBidder` | `String?` |  |  |
| `winnerWallet` | `String?` |  |  |
| `closedAt` | `DateTime?` |  |  |
| `createdAt` | `DateTime` | `@default(now())` |  |
| `updatedAt` | `DateTime` | `@updatedAt` |  |
| `bids` | [`AuctionBid[]`](#auctionbid) |  |  |

**Model attributes**

- `@@index([keyId, status])`
- `@@index([status, currentBid])`

### AuctionBid

| Field | Type | Attributes | Description |
| --- | --- | --- | --- |
| `id` | `String` | `@id @default(cuid())` |  |
| `auctionId` | `String` |  |  |
| `bidderId` | `String` |  |  |
| `amount` | `Decimal` | `@db.Decimal(20, 7)` |  |
| `status` | `String` | `@default("ACTIVE")` | ACTIVE &#124; REFUNDED |
| `refundedAt` | `DateTime?` |  |  |
| `createdAt` | `DateTime` | `@default(now())` |  |
| `updatedAt` | `DateTime` | `@updatedAt` |  |
| `auction` | [`Auction`](#auction) | `@relation(fields: [auctionId], references: [id], onDelete: Cascade)` |  |

**Model attributes**

- `@@index([auctionId, status, amount])`
- `@@index([bidderId, status])`

## audit.prisma

[Schema source](../../prisma/schema/audit.prisma)

### AuditEvent

| Field | Type | Attributes | Description |
| --- | --- | --- | --- |
| `id` | `String` | `@id @default(cuid())` |  |
| `actor` | `String` |  |  |
| `action` | `String` |  |  |
| `target` | `String` |  |  |
| `targetId` | `String` |  |  |
| `metadata` | `Json?` |  |  |
| `createdAt` | `DateTime` | `@default(now())` |  |

### AuditLog

| Field | Type | Attributes | Description |
| --- | --- | --- | --- |
| `id` | `String` | `@id @default(cuid())` |  |
| `actorWallet` | `String` |  |  |
| `actionType` | `String` |  |  |
| `targetId` | `String?` |  |  |
| `payload` | `Json?` |  |  |
| `createdAt` | `DateTime` | `@default(now())` |  |

**Model attributes**

- `@@index([actionType, createdAt(sort: Desc)])`
- `@@index([createdAt(sort: Desc)])`
- `@@index([actorWallet])`

## auto-invest.prisma

[Schema source](../../prisma/schema/auto-invest.prisma)

### AutoInvestRule

A user-configured auto-invest rule, owned by a Stellar wallet. The rule is associated with the caller's wallet address resolved from the authenticated JWT; clients never supply a wallet identifier directly.

| Field | Type | Attributes | Description |
| --- | --- | --- | --- |
| `id` | `String` | `@id @default(cuid())` |  |
| `walletAddress` | `String` |  | Stellar wallet address that owns this rule (resolved from JWT, never trusted from the client). |
| `category` | `String` |  | Creator key category this rule matches (e.g. "music", "gaming"). |
| `minRating` | `Decimal?` | `@db.Decimal(3, 2)` | Minimum key rating required to match (0.00-5.00). Null means no rating floor; keys with no rating never match a rule that sets minRating. |
| `maxPrice` | `Decimal` | `@db.Decimal(20, 7)` | Maximum price per key in XLM the rule will pay (7 decimal places). |
| `maxPerKey` | `Int` | `@default(1)` | Maximum number of keys to purchase under this rule for a single listing. |
| `isActive` | `Boolean` | `@default(true)` | Whether the rule is eligible for execution. Inactive rules are skipped. |
| `createdAt` | `DateTime` | `@default(now())` |  |
| `updatedAt` | `DateTime` | `@updatedAt` |  |

**Model attributes**

- `@@index([walletAddress])`
- `@@index([walletAddress, isActive])`
- `@@map("auto_invest_rules")`

### AutoInvestExecution

Record of a single auto-invest execution attempt for a rule + listing. The unique constraint on (ruleId, listingId) is the idempotency key that prevents duplicate purchases for the same rule and listing across retries and duplicate listing events.

| Field | Type | Attributes | Description |
| --- | --- | --- | --- |
| `id` | `String` | `@id @default(cuid())` |  |
| `ruleId` | `String` |  |  |
| `listingId` | `String` |  | Creator key / listing identifier (CreatorProfile.id) that was evaluated. |
| `status` | `String` | `@default("PENDING")` | PENDING &#124; EXECUTED &#124; FAILED &#124; SKIPPED_INSUFFICIENT_BALANCE |
| `transactionHash` | `String?` |  |  |
| `createdAt` | `DateTime` | `@default(now())` |  |
| `updatedAt` | `DateTime` | `@updatedAt` |  |

**Model attributes**

- `@@unique([ruleId, listingId])`
- `@@index([ruleId])`
- `@@index([listingId])`
- `@@map("auto_invest_executions")`

## backfill.prisma

[Schema source](../../prisma/schema/backfill.prisma)

### BackfillJob

| Field | Type | Attributes | Description |
| --- | --- | --- | --- |
| `id` | `String` | `@id @default(cuid())` |  |
| `runKey` | `String` |  | Stable identifier for the run: hash of contract, range and shard count. |
| `shardIndex` | `Int` |  |  |
| `contractId` | `String` |  |  |
| `fromLedger` | `Int` |  |  |
| `toLedger` | `Int` |  |  |
| `status` | `String` | `@default("PENDING")` | "PENDING" &#124; "RUNNING" &#124; "COMPLETED" &#124; "FAILED" |
| `attempts` | `Int` | `@default(0)` |  |
| `eventsFetched` | `Int` | `@default(0)` |  |
| `eventsInserted` | `Int` | `@default(0)` |  |
| `eventsDuplicate` | `Int` | `@default(0)` |  |
| `lastError` | `String?` |  |  |
| `startedAt` | `DateTime?` |  |  |
| `completedAt` | `DateTime?` |  |  |
| `createdAt` | `DateTime` | `@default(now())` |  |
| `updatedAt` | `DateTime` | `@updatedAt` |  |

**Model attributes**

- `@@unique([runKey, shardIndex])`
- `@@index([status])`
- `@@map("backfill_jobs")`

## badge-mint.prisma

[Schema source](../../prisma/schema/badge-mint.prisma)

### BadgeMintLog

Audit log of every badge mint the trigger service attempts. One row per (wallet, badgeType): the unique constraint is the deduplication guard that prevents a wallet from being awarded the same badge type more than once. Rows move PENDING -&gt; MINTED on a confirmed on-chain mint, or PENDING -&gt; FAILED when minting is ultimately rejected (a FAILED row may be retried).

| Field | Type | Attributes | Description |
| --- | --- | --- | --- |
| `id` | `String` | `@id @default(cuid())` |  |
| `wallet` | `String` |  | Wallet the badge is awarded to. |
| `badgeType` | `String` |  | Badge kind: FIRST_BUYER &#124; WHALE_HOLDER &#124; GOVERNANCE_VOTER &#124; DIAMOND_HANDS &#124; TOP_TRADER. |
| `status` | `String` | `@default("PENDING")` | PENDING &#124; MINTED &#124; FAILED |
| `triggerEvent` | `String` |  | Qualifying event that triggered the award: first_swap &#124; whale_swap &#124; vote_cast &#124; hold_milestone &#124; leaderboard_entry. |
| `txHash` | `String?` |  | Soroban transaction hash of the confirmed mint (null until minted). |
| `attempts` | `Int` | `@default(0)` | Number of mint attempts made by the retry loop (0 until the first try). |
| `error` | `String?` |  | Last error message seen while minting (null once minted). |
| `metadata` | `Json?` |  | Qualifying context captured from the event (amount, rank, duration, ...). |
| `mintedAt` | `DateTime?` |  | When the mint confirmed on-chain (null until minted). |
| `createdAt` | `DateTime` | `@default(now())` |  |
| `updatedAt` | `DateTime` | `@updatedAt` |  |

**Model attributes**

- `@@unique([wallet, badgeType])`
- `@@index([wallet])`
- `@@index([badgeType])`
- `@@index([status])`
- `@@map("badge_mint_log")`

### WalletBadge

On-chain badge mints indexed by their original chain position.

| Field | Type | Attributes | Description |
| --- | --- | --- | --- |
| `id` | `String` | `@id @default(cuid())` |  |
| `wallet` | `String` |  |  |
| `badgeType` | `String` |  |  |
| `mintedAt` | `DateTime` |  |  |
| `txHash` | `String` |  |  |
| `eventIndex` | `Int` |  |  |
| `ledger` | `Int` |  |  |

**Model attributes**

- `@@unique([wallet, badgeType])`
- `@@unique([txHash, eventIndex])`
- `@@index([wallet, mintedAt])`
- `@@map("wallet_badges")`

## balance-checkpoint.prisma

[Schema source](../../prisma/schema/balance-checkpoint.prisma)

### BalanceCheckpoint

| Field | Type | Attributes | Description |
| --- | --- | --- | --- |
| `id` | `String` | `@id @default(cuid())` |  |
| `holder` | `String` |  |  |
| `keyId` | `String` |  |  |
| `ledger` | `Int` |  |  |
| `balance` | `Decimal` | `@db.Decimal(20, 7)` |  |
| `timestamp` | `DateTime` | `@default(now())` |  |
| `createdAt` | `DateTime` | `@default(now())` |  |
| `updatedAt` | `DateTime` | `@updatedAt` |  |

**Model attributes**

- `@@unique([holder, keyId, ledger])`
- `@@index([holder, keyId, ledger])`
- `@@index([keyId, holder, ledger])`
- `@@index([timestamp])`
- `@@map("balance_checkpoints")`

## bounty.prisma

[Schema source](../../prisma/schema/bounty.prisma)

### Bounty

| Field | Type | Attributes | Description |
| --- | --- | --- | --- |
| `id` | `String` | `@id @default(cuid())` |  |
| `onChainId` | `String` | `@unique` |  |
| `keyId` | `String` |  |  |
| `creatorHandle` | `String` |  |  |
| `creatorWallet` | `String` |  |  |
| `title` | `String` |  |  |
| `description` | `String?` |  |  |
| `rewardAmount` | `BigInt` |  |  |
| `awardedAmount` | `BigInt` | `@default(0)` |  |
| `reclaimedAmount` | `BigInt` | `@default(0)` |  |
| `maxWinners` | `Int` | `@default(1)` |  |
| `winnersCount` | `Int` | `@default(0)` |  |
| `deadlineLedger` | `Int` |  |  |
| `reclaimedAtLedger` | `Int?` |  |  |
| `txHash` | `String` |  |  |
| `eventIndex` | `Int` |  |  |
| `createdAt` | `DateTime` | `@default(now())` |  |
| `updatedAt` | `DateTime` | `@updatedAt` |  |
| `submissions` | [`BountySubmission[]`](#bountysubmission) |  |  |
| `awards` | [`BountyAward[]`](#bountyaward) |  |  |

**Model attributes**

- `@@index([keyId])`
- `@@index([creatorHandle])`
- `@@index([rewardAmount])`
- `@@map("bounties")`

### BountySubmission

| Field | Type | Attributes | Description |
| --- | --- | --- | --- |
| `id` | `String` | `@id @default(cuid())` |  |
| `bountyId` | `String` |  |  |
| `submissionId` | `String` |  |  |
| `submitter` | `String` |  |  |
| `contentUri` | `String` |  |  |
| `ledger` | `Int` |  |  |
| `txHash` | `String` |  |  |
| `eventIndex` | `Int` |  |  |
| `createdAt` | `DateTime` | `@default(now())` |  |
| `bounty` | [`Bounty`](#bounty) | `@relation(fields: [bountyId], references: [id], onDelete: Cascade)` |  |

**Model attributes**

- `@@unique([txHash, eventIndex])`
- `@@unique([bountyId, submissionId])`
- `@@index([bountyId])`
- `@@map("bounty_submissions")`

### BountyAward

| Field | Type | Attributes | Description |
| --- | --- | --- | --- |
| `id` | `String` | `@id @default(cuid())` |  |
| `bountyId` | `String` |  |  |
| `submissionId` | `String?` |  |  |
| `winner` | `String` |  |  |
| `amount` | `BigInt` |  |  |
| `ledger` | `Int` |  |  |
| `txHash` | `String` |  |  |
| `eventIndex` | `Int` |  |  |
| `createdAt` | `DateTime` | `@default(now())` |  |
| `bounty` | [`Bounty`](#bounty) | `@relation(fields: [bountyId], references: [id], onDelete: Cascade)` |  |

**Model attributes**

- `@@unique([txHash, eventIndex])`
- `@@index([bountyId])`
- `@@map("bounty_awards")`

## broadcast.prisma

[Schema source](../../prisma/schema/broadcast.prisma)

### BroadcastConsent

| Field | Type | Attributes | Description |
| --- | --- | --- | --- |
| `id` | `String` | `@id @default(cuid())` |  |
| `userId` | `String` |  |  |
| `wallet` | `String` |  |  |
| `keyId` | `String` |  |  |
| `email` | `String` |  |  |
| `status` | `String` | `@default("PENDING")` | PENDING &#124; CONFIRMED &#124; OPTED_OUT |
| `confirmTokenHash` | `String?` |  |  |
| `confirmExpiresAt` | `DateTime?` |  |  |
| `confirmedAt` | `DateTime?` |  |  |
| `optedOutAt` | `DateTime?` |  |  |
| `createdAt` | `DateTime` | `@default(now())` |  |
| `updatedAt` | `DateTime` | `@updatedAt` |  |

**Model attributes**

- `@@unique([userId, keyId])`
- `@@index([keyId, status])`
- `@@index([email])`
- `@@map("broadcast_consents")`

### EmailSuppression

| Field | Type | Attributes | Description |
| --- | --- | --- | --- |
| `id` | `String` | `@id @default(cuid())` |  |
| `email` | `String` | `@unique` |  |
| `reason` | `String` |  | UNSUBSCRIBE &#124; BOUNCE &#124; COMPLAINT |
| `createdAt` | `DateTime` | `@default(now())` |  |

**Model attributes**

- `@@map("email_suppressions")`

### Broadcast

| Field | Type | Attributes | Description |
| --- | --- | --- | --- |
| `id` | `String` | `@id @default(cuid())` |  |
| `creatorId` | `String` |  |  |
| `subject` | `String` |  |  |
| `bodyHtml` | `String` |  |  |
| `bodyText` | `String?` |  |  |
| `minBalance` | `Decimal` | `@default(0) @db.Decimal(20, 7)` |  |
| `status` | `String` | `@default("SCHEDULED")` | SCHEDULED &#124; SENDING &#124; COMPLETED &#124; FAILED |
| `scheduledFor` | `DateTime` | `@default(now())` |  |
| `sentAt` | `DateTime?` |  |  |
| `recipientCount` | `Int` | `@default(0)` |  |
| `sentCount` | `Int` | `@default(0)` |  |
| `failedCount` | `Int` | `@default(0)` |  |
| `bouncedCount` | `Int` | `@default(0)` |  |
| `suppressedCount` | `Int` | `@default(0)` |  |
| `createdAt` | `DateTime` | `@default(now())` |  |
| `updatedAt` | `DateTime` | `@updatedAt` |  |
| `deliveries` | [`BroadcastDelivery[]`](#broadcastdelivery) |  |  |

**Model attributes**

- `@@index([creatorId, createdAt])`
- `@@index([status, scheduledFor])`
- `@@map("broadcasts")`

### BroadcastDelivery

| Field | Type | Attributes | Description |
| --- | --- | --- | --- |
| `id` | `String` | `@id @default(cuid())` |  |
| `broadcastId` | `String` |  |  |
| `consentId` | `String?` |  |  |
| `recipientEmail` | `String` |  |  |
| `wallet` | `String` |  |  |
| `status` | `String` | `@default("PENDING")` | PENDING &#124; SENT &#124; FAILED &#124; BOUNCED &#124; SUPPRESSED |
| `attempts` | `Int` | `@default(0)` |  |
| `lastError` | `String?` |  |  |
| `sentAt` | `DateTime?` |  |  |
| `createdAt` | `DateTime` | `@default(now())` |  |
| `updatedAt` | `DateTime` | `@updatedAt` |  |
| `broadcast` | [`Broadcast`](#broadcast) | `@relation(fields: [broadcastId], references: [id], onDelete: Cascade)` |  |

**Model attributes**

- `@@unique([broadcastId, recipientEmail])`
- `@@index([broadcastId, status])`
- `@@map("broadcast_deliveries")`

## bundle-trade.prisma

[Schema source](../../prisma/schema/bundle-trade.prisma)

### BundleTrade

| Field | Type | Attributes | Description |
| --- | --- | --- | --- |
| `id` | `String` | `@id @default(cuid())` |  |
| `wallet` | `String` |  |  |
| `buyer` | `String` | `@default("")` |  |
| `totalCost` | `String` | `@map("total_cost")` |  |
| `itemCount` | `Int` | `@map("item_count")` |  |
| `items` | `Json` |  |  |
| `ledger` | `Int` |  |  |
| `txHash` | `String` | `@map("tx_hash")` |  |
| `timestamp` | `DateTime` |  |  |
| `createdAt` | `DateTime` | `@default(now()) @map("created_at")` |  |

**Model attributes**

- `@@unique([ledger, txHash])`
- `@@index([wallet])`
- `@@index([buyer])`
- `@@index([ledger])`
- `@@index([timestamp])`
- `@@map("bundle_trades")`

## buyback.prisma

[Schema source](../../prisma/schema/buyback.prisma)

### BuybackPool

| Field | Type | Attributes | Description |
| --- | --- | --- | --- |
| `id` | `String` | `@id @default(cuid())` |  |
| `creatorId` | `String` | `@unique` |  |
| `balanceXlm` | `Decimal` | `@default(0) @db.Decimal(20, 7)` |  |
| `lastUpdatedAt` | `DateTime` | `@updatedAt` |  |
| `lastEventLedger` | `Int?` |  |  |
| `createdAt` | `DateTime` | `@default(now())` |  |
| `contributions` | [`BuybackContribution[]`](#buybackcontribution) |  |  |

**Model attributes**

- `@@index([creatorId])`
- `@@index([lastUpdatedAt(sort: Desc)])`

### BuybackContribution

| Field | Type | Attributes | Description |
| --- | --- | --- | --- |
| `id` | `String` | `@id @default(cuid())` |  |
| `poolId` | `String` |  |  |
| `creatorId` | `String` |  |  |
| `amountXlm` | `Decimal` | `@db.Decimal(20, 7)` |  |
| `sourceType` | `String` | `@default("SELL_TAX")` | SELL_TAX, ADMIN_DEPOSIT, etc. |
| `ledger` | `Int` |  |  |
| `txHash` | `String` |  |  |
| `eventIndex` | `Int` |  |  |
| `createdAt` | `DateTime` | `@default(now())` |  |
| `pool` | [`BuybackPool`](#buybackpool) | `@relation(fields: [poolId], references: [id], onDelete: Cascade)` |  |

**Model attributes**

- `@@unique([ledger, txHash, eventIndex])`
- `@@index([creatorId])`
- `@@index([poolId])`
- `@@index([createdAt(sort: Desc)])`

### BuybackExecution

| Field | Type | Attributes | Description |
| --- | --- | --- | --- |
| `id` | `String` | `@id @default(cuid())` |  |
| `creatorId` | `String` |  |  |
| `amountXlm` | `Decimal` | `@db.Decimal(20, 7)` |  |
| `executedBy` | `String` |  | Admin wallet |
| `status` | `String` | `@default("PENDING")` | PENDING, COMPLETED, FAILED |
| `txHash` | `String?` |  |  |
| `failureReason` | `String?` |  |  |
| `createdAt` | `DateTime` | `@default(now())` |  |
| `updatedAt` | `DateTime` | `@updatedAt` |  |

**Model attributes**

- `@@index([creatorId])`
- `@@index([status])`
- `@@index([createdAt(sort: Desc)])`

## callback-transfer.prisma

[Schema source](../../prisma/schema/callback-transfer.prisma)

### CallbackTransfer

CallbackTransfer (#1274): a transfer whose execution invoked a callback on a contract — indexed from the chain by the indexer.  Dedup: `@@unique([txHash, eventIndex])` so a replayed indexer batch stores the record once (upsert with skipDuplicates at write time).

| Field | Type | Attributes | Description |
| --- | --- | --- | --- |
| `id` | `String` | `@id @default(cuid())` |  |
| `from` | `String` |  |  |
| `toContract` | `String` |  |  |
| `keyId` | `String` |  |  |
| `amount` | `String` |  |  |
| `dataHash` | `String` |  |  |
| `ledger` | `Int` |  |  |
| `txHash` | `String` |  |  |
| `eventIndex` | `Int` |  |  |
| `createdAt` | `DateTime` | `@default(now())` |  |

**Model attributes**

- `@@unique([txHash, eventIndex])`

## campaign.prisma

[Schema source](../../prisma/schema/campaign.prisma)

### Campaign

| Field | Type | Attributes | Description |
| --- | --- | --- | --- |
| `id` | `String` | `@id @default(cuid())` |  |
| `name` | `String` |  |  |
| `description` | `String?` |  |  |
| `status` | `String` | `@default("ACTIVE")` | ACTIVE &#124; CLAIMABLE &#124; ENDED |
| `criteriaType` | `String` | `@default("TRADE_VOLUME")` | TRADE_VOLUME &#124; TRADE_COUNT &#124; ACTIVITY_COUNT &#124; HOLD_DAYS |
| `threshold` | `Decimal` | `@default(0) @db.Decimal(78, 30)` |  |
| `criteria` | `Json?` |  |  |
| `startDate` | `DateTime` | `@default(now())` |  |
| `endDate` | `DateTime` |  |  |
| `contractAddress` | `String?` |  |  |
| `lastCheckedAt` | `DateTime?` |  |  |
| `rewardPool` | `Decimal` | `@default(0) @db.Decimal(39, 0)` | Total allocation announced by CampaignCreated. |
| `ledger` | `Int?` |  | Last applied CampaignCreated position; stale replays cannot reset dates. |
| `eventIndex` | `Int?` |  |  |
| `txHash` | `String?` |  |  |
| `createdAt` | `DateTime` | `@default(now())` |  |
| `updatedAt` | `DateTime` | `@updatedAt` |  |
| `qualifications` | [`CampaignQualificationLog[]`](#campaignqualificationlog) |  |  |

**Model attributes**

- `@@index([status])`
- `@@index([startDate, endDate])`
- `@@map("campaigns")`

### CampaignQualificationLog

| Field | Type | Attributes | Description |
| --- | --- | --- | --- |
| `id` | `String` | `@id @default(cuid())` |  |
| `campaignId` | `String` |  |  |
| `wallet` | `String` |  |  |
| `status` | `String` | `@default("QUALIFIED")` | QUALIFIED &#124; FAILED |
| `metricValue` | `Decimal?` |  |  |
| `txHash` | `String?` |  |  |
| `error` | `String?` |  |  |
| `qualifiedAt` | `DateTime` | `@default(now())` |  |
| `createdAt` | `DateTime` | `@default(now())` |  |
| `updatedAt` | `DateTime` | `@updatedAt` |  |
| `campaign` | [`Campaign`](#campaign) | `@relation(fields: [campaignId], references: [id], onDelete: Cascade)` |  |

**Model attributes**

- `@@unique([campaignId, wallet])`
- `@@index([campaignId])`
- `@@index([wallet])`
- `@@index([status])`
- `@@map("campaign_qualification_log")`

### CampaignEligibility

On-chain qualification and cumulative claims. No FK: event delivery may precede CampaignCreated, and its eligibility must remain indexable.

| Field | Type | Attributes | Description |
| --- | --- | --- | --- |
| `id` | `String` | `@id @default(cuid())` |  |
| `campaignId` | `String` |  |  |
| `wallet` | `String` |  |  |
| `eligible` | `Boolean` | `@default(false)` |  |
| `score` | `Decimal` | `@default(0) @db.Decimal(39, 0)` |  |
| `criteriaProgress` | `Json?` |  |  |
| `claimedAmount` | `Decimal` | `@default(0) @db.Decimal(39, 0)` |  |
| `claimed` | `Boolean` | `@default(false)` | Claims are one-time, even when integer rounding pays zero. |
| `ledger` | `Int?` |  |  |
| `eventIndex` | `Int?` |  |  |
| `txHash` | `String?` |  |  |
| `qualifiedAt` | `DateTime?` |  |  |
| `updatedAt` | `DateTime` | `@updatedAt` |  |

**Model attributes**

- `@@unique([campaignId, wallet])`
- `@@index([campaignId, eligible, score(sort: Desc), wallet])`
- `@@index([wallet])`
- `@@map("campaign_eligibility")`

### CampaignEvent

Unique chain position makes reward claims additive exactly once.

| Field | Type | Attributes | Description |
| --- | --- | --- | --- |
| `id` | `String` | `@id @default(cuid())` |  |
| `campaignId` | `String` |  |  |
| `type` | `String` |  |  |
| `wallet` | `String?` |  |  |
| `ledger` | `Int` |  |  |
| `txHash` | `String` |  |  |
| `eventIndex` | `Int` |  |  |
| `totalScore` | `Decimal?` | `@db.Decimal(39, 0)` | Cumulative on-chain score emitted by WalletQualified. |
| `payload` | `Json` |  |  |
| `occurredAt` | `DateTime` |  |  |
| `createdAt` | `DateTime` | `@default(now())` |  |

**Model attributes**

- `@@unique([txHash, eventIndex])`
- `@@index([campaignId, ledger, eventIndex])`
- `@@index([campaignId, type, totalScore(sort: Desc)])`
- `@@map("campaign_events")`

## circuit-breaker.prisma

[Schema source](../../prisma/schema/circuit-breaker.prisma)

### CircuitBreakerTrip

One indexed CircuitBreakerTripped contract event.

| Field | Type | Attributes | Description |
| --- | --- | --- | --- |
| `id` | `String` | `@id @default(cuid())` |  |
| `keyId` | `String` |  | Creator profile id whose breaker tripped (resolved from the event). |
| `creatorWallet` | `String` |  | Wallet that owns the creator's key; the notification recipient. |
| `actualBps` | `Int` |  | Price movement observed on-chain, in basis points. |
| `maxBps` | `Int?` |  | Configured threshold at the time of the trip, in basis points. |
| `ledger` | `Int` |  |  |
| `txHash` | `String` |  |  |
| `eventIndex` | `Int` |  |  |
| `occurredAt` | `DateTime` |  | When the trip happened on-chain. |
| `createdAt` | `DateTime` | `@default(now())` |  |

**Model attributes**

- `@@unique([txHash, eventIndex])`
- `@@index([keyId, occurredAt])`
- `@@index([creatorWallet, occurredAt])`
- `@@index([occurredAt])`
- `@@map("circuit_breaker_trips")`

## comment.prisma

[Schema source](../../prisma/schema/comment.prisma)

### Comment

Key comments with one level of threading and creator moderation (#1221).

| Field | Type | Attributes | Description |
| --- | --- | --- | --- |
| `id` | `String` | `@id @default(cuid())` |  |
| `keyId` | `String` | `@map("key_id")` |  |
| `author` | `String` |  |  |
| `parentId` | `String?` | `@map("parent_id")` |  |
| `body` | `String` |  |  |
| `hidden` | `Boolean` | `@default(false)` |  |
| `createdAt` | `DateTime` | `@default(now()) @map("created_at")` |  |
| `parent` | [`Comment?`](#comment) | `@relation("CommentReplies", fields: [parentId], references: [id], onDelete: Cascade)` |  |
| `replies` | [`Comment[]`](#comment) | `@relation("CommentReplies")` |  |

**Model attributes**

- `@@index([keyId, parentId, createdAt])`
- `@@index([parentId])`
- `@@map("comments")`

## community-poll.prisma

[Schema source](../../prisma/schema/community-poll.prisma)

### KeyPoll

| Field | Type | Attributes | Description |
| --- | --- | --- | --- |
| `id` | `String` | `@id @default(cuid())` |  |
| `keyId` | `String` |  |  |
| `pollId` | `String` |  |  |
| `question` | `String` |  |  |
| `options` | `Json` |  |  |
| `expiresAt` | `DateTime` |  |  |
| `status` | `String` | `@default("active")` |  |
| `closedAt` | `DateTime?` |  |  |
| `createdAt` | `DateTime` | `@default(now())` |  |
| `updatedAt` | `DateTime` | `@updatedAt` |  |

**Model attributes**

- `@@unique([keyId, pollId])`
- `@@index([keyId, status])`
- `@@index([keyId, expiresAt])`
- `@@map("key_polls")`

### KeyPollVote

| Field | Type | Attributes | Description |
| --- | --- | --- | --- |
| `id` | `String` | `@id @default(cuid())` |  |
| `keyId` | `String` |  |  |
| `pollId` | `String` |  |  |
| `wallet` | `String` |  |  |
| `optionIndex` | `Int` |  |  |
| `weight` | `Decimal` | `@db.Decimal(30, 7)` |  |
| `txHash` | `String` |  |  |
| `eventIndex` | `Int` |  |  |
| `castAt` | `DateTime` | `@default(now())` |  |

**Model attributes**

- `@@unique([keyId, pollId, wallet])`
- `@@unique([txHash, eventIndex])`
- `@@index([keyId, pollId, optionIndex])`
- `@@map("poll_votes")`

## contract-transaction.prisma

[Schema source](../../prisma/schema/contract-transaction.prisma)

### ContractTransaction

A Soroban contract transaction submitted through the contract interaction service. Rows are created as soon as the RPC returns a transaction hash (status PENDING) and are updated when the transaction is observed on a ledger (CONFIRMED) or rejected on-chain (FAILED).

| Field | Type | Attributes | Description |
| --- | --- | --- | --- |
| `id` | `String` | `@id @default(cuid())` |  |
| `txHash` | `String` | `@unique` | Stellar/Soroban transaction hash (hex, as returned by sendTransaction). |
| `operation` | `String` |  | Logical operation routed through the service: buy &#124; sell &#124; stake &#124; governance &#124; claim. |
| `submitterWallet` | `String` |  | Wallet that requested the submission. |
| `status` | `String` | `@default("PENDING")` | PENDING &#124; CONFIRMED &#124; FAILED |
| `attempts` | `Int` | `@default(1)` | Number of submit attempts made by the retry loop (1 = first attempt). |
| `lastError` | `String?` |  | Last error message seen during submission or confirmation polling. |
| `errorKind` | `String?` |  | Machine-readable error kind: user &#124; transient (null when resolved OK). |
| `ledger` | `Int?` |  | Ledger sequence that included the transaction (null until confirmed). |
| `resultXdr` | `String?` |  | Base64 XDR of the transaction result (null until resolved). |
| `createdAt` | `DateTime` | `@default(now())` |  |
| `updatedAt` | `DateTime` | `@updatedAt` |  |

**Model attributes**

- `@@index([status])`
- `@@index([submitterWallet])`
- `@@index([createdAt])`

## contract-upgrade.prisma

[Schema source](../../prisma/schema/contract-upgrade.prisma)

### ContractUpgrade

| Field | Type | Attributes | Description |
| --- | --- | --- | --- |
| `id` | `String` | `@id` |  |
| `fromVersion` | `String` |  |  |
| `toVersion` | `String` |  |  |
| `scheduledAt` | `DateTime` |  |  |
| `executableAt` | `DateTime` |  |  |
| `executedAt` | `DateTime?` |  |  |
| `status` | `ContractUpgradeStatus` | `@default(PENDING)` |  |
| `scheduleTxHash` | `String` |  |  |
| `scheduleEventIndex` | `Int` |  |  |
| `executedTxHash` | `String?` |  |  |
| `executedEventIndex` | `Int?` |  |  |
| `cancelledTxHash` | `String?` |  |  |
| `cancelledEventIndex` | `Int?` |  |  |

**Model attributes**

- `@@unique([scheduleTxHash, scheduleEventIndex])`
- `@@unique([executedTxHash, executedEventIndex])`
- `@@unique([cancelledTxHash, cancelledEventIndex])`
- `@@index([status, scheduledAt])`
- `@@map("contract_upgrades")`

## conviction.prisma

[Schema source](../../prisma/schema/conviction.prisma)

### ConvictionStake

| Field | Type | Attributes | Description |
| --- | --- | --- | --- |
| `id` | `String` | `@id @default(cuid())` |  |
| `proposalId` | `String` |  |  |
| `keyId` | `String` |  |  |
| `wallet` | `String` |  |  |
| `amount` | `BigInt` | `@default(0)` |  |
| `stakedAtLedger` | `Int` |  |  |
| `unstakedAtLedger` | `Int?` |  |  |
| `isActive` | `Boolean` | `@default(true)` |  |
| `lastEventId` | `String?` |  |  |
| `createdAt` | `DateTime` | `@default(now())` |  |
| `updatedAt` | `DateTime` | `@updatedAt` |  |

**Model attributes**

- `@@unique([proposalId, wallet])`
- `@@index([proposalId, isActive])`
- `@@index([keyId, wallet])`
- `@@map("conviction_stakes")`

### ConvictionSnapshot

| Field | Type | Attributes | Description |
| --- | --- | --- | --- |
| `id` | `String` | `@id @default(cuid())` |  |
| `proposalId` | `String` |  |  |
| `keyId` | `String` |  |  |
| `ledger` | `Int` |  |  |
| `totalStaked` | `BigInt` | `@default(0)` |  |
| `conviction` | `BigInt` | `@default(0)` |  |
| `threshold` | `BigInt` | `@default(0)` |  |
| `executed` | `Boolean` | `@default(false)` |  |
| `txHash` | `String` |  |  |
| `eventIndex` | `Int` |  |  |
| `createdAt` | `DateTime` | `@default(now())` |  |

**Model attributes**

- `@@unique([txHash, eventIndex])`
- `@@index([proposalId, ledger])`
- `@@map("conviction_snapshots")`

### RagequitExit

| Field | Type | Attributes | Description |
| --- | --- | --- | --- |
| `id` | `String` | `@id @default(cuid())` |  |
| `proposalId` | `String` |  |  |
| `keyId` | `String` |  |  |
| `wallet` | `String` |  |  |
| `amount` | `BigInt` |  |  |
| `ledger` | `Int` |  |  |
| `txHash` | `String` |  |  |
| `eventIndex` | `Int` |  |  |
| `createdAt` | `DateTime` | `@default(now())` |  |

**Model attributes**

- `@@unique([txHash, eventIndex])`
- `@@unique([proposalId, wallet])`
- `@@index([proposalId])`
- `@@map("ragequit_exits")`

## creator-verification.prisma

[Schema source](../../prisma/schema/creator-verification.prisma)

### VerificationApplication

A creator's request for the verified badge. Each application has its own proof code. Rejected creators can apply again; earlier applications and their decisions are kept.

| Field | Type | Attributes | Description |
| --- | --- | --- | --- |
| `id` | `String` | `@id @default(cuid())` |  |
| `creatorId` | `String` |  |  |
| `status` | `String` | `@default("submitted")` | "submitted" &#124; "in_review" &#124; "approved" &#124; "rejected" |
| `legalNameHash` | `String` |  | Keyed HMAC of the normalized legal name. The name itself is not stored. |
| `proofCode` | `String` | `@unique` | Code the creator places on each linked account. Unique per application. |
| `reviewerId` | `String?` |  | Reviewer (admin id) who claimed the application. |
| `decisionNote` | `String?` |  | Note recorded with the latest decision. |
| `submittedAt` | `DateTime` | `@default(now())` |  |
| `reviewedAt` | `DateTime?` |  |  |
| `decidedAt` | `DateTime?` |  |  |
| `createdAt` | `DateTime` | `@default(now())` |  |
| `updatedAt` | `DateTime` | `@updatedAt` |  |
| `creator` | [`CreatorProfile`](#creatorprofile) | `@relation(fields: [creatorId], references: [id], onDelete: Cascade)` |  |
| `proofs` | [`VerificationProof[]`](#verificationproof) |  |  |
| `decisions` | [`VerificationDecision[]`](#verificationdecision) |  |  |

**Model attributes**

- `@@index([status, submittedAt])`
- `@@index([creatorId, createdAt])`
- `@@map("verification_applications")`

### VerificationProof

One linked account the creator asked us to check for the proof code.

| Field | Type | Attributes | Description |
| --- | --- | --- | --- |
| `id` | `String` | `@id @default(cuid())` |  |
| `applicationId` | `String` |  |  |
| `provider` | `String` |  | Provider key from the proof provider registry, e.g. "github". |
| `url` | `String` |  |  |
| `status` | `String` | `@default("pending")` | "pending" &#124; "passed" &#124; "failed" |
| `failureReason` | `String?` |  |  |
| `checkedAt` | `DateTime?` |  |  |
| `createdAt` | `DateTime` | `@default(now())` |  |
| `application` | [`VerificationApplication`](#verificationapplication) | `@relation(fields: [applicationId], references: [id], onDelete: Cascade)` |  |

**Model attributes**

- `@@index([applicationId])`
- `@@map("verification_proofs")`

### VerificationDecision

Append-only log of reviewer actions on an application.

| Field | Type | Attributes | Description |
| --- | --- | --- | --- |
| `id` | `String` | `@id @default(cuid())` |  |
| `applicationId` | `String` |  |  |
| `status` | `String` |  | "in_review" &#124; "approved" &#124; "rejected" |
| `reviewerId` | `String` |  |  |
| `note` | `String` |  |  |
| `createdAt` | `DateTime` | `@default(now())` |  |
| `application` | [`VerificationApplication`](#verificationapplication) | `@relation(fields: [applicationId], references: [id], onDelete: Cascade)` |  |

**Model attributes**

- `@@index([applicationId, createdAt])`
- `@@map("verification_decisions")`

## creator.prisma

[Schema source](../../prisma/schema/creator.prisma)

### CreatorProfile

| Field | Type | Attributes | Description |
| --- | --- | --- | --- |
| `id` | `String` | `@id @default(cuid())` |  |
| `userId` | `String` |  |  |
| `handle` | `String` | `@unique` |  |
| `displayName` | `String` |  |  |
| `bio` | `String?` |  |  |
| `avatarUrl` | `String?` |  |  |
| `avatarCid` | `String?` | `@map("avatar_cid")` |  |
| `twitter` | `String?` |  |  |
| `website` | `String?` |  |  |
| `discord` | `String?` |  |  |
| `perkSummary` | `String?` |  |  |
| `isVerified` | `Boolean` | `@default(false)` |  |
| `verifiedAt` | `DateTime?` |  | When the creator's verification was approved (#1324). Null until approved. |
| `tradingPaused` | `Boolean` | `@default(false)` |  |
| `circulatingSupply` | `Decimal` | `@default(0)` |  |
| `supplyCap` | `Int?` |  | Maximum number of keys that can exist (null = uncapped). |
| `burnedSupply` | `Int` | `@default(0)` | Number of keys that have been burned. |
| `currentMilestone` | `Int` | `@default(0) @map("current_milestone")` | Current milestone tier reached by supply. |
| `creatorRoyaltyBuyBps` | `Int` | `@default(0)` | Creator royalty charged on buys, in basis points (100 = 1%). |
| `creatorRoyaltySellBps` | `Int` | `@default(0)` | Creator royalty charged on sells, in basis points (100 = 1%). |
| `holderCapBps` | `Int` | `@default(2500) @map("holder_cap_bps")` | Maximum percentage of total supply a single wallet can hold in basis points (default 2500 = 25%). |
| `circuitBreakerThreshold` | `Int` | `@default(3000) @map("circuit_breaker_threshold")` | Circuit breaker price movement threshold in basis points (default 3000 = 30%). |
| `deprecatedAt` | `DateTime?` |  | When the key was deprecated (#882); null while the key is active. |
| `buybackPriceXlm` | `Decimal?` | `@db.Decimal(20, 7)` | Guaranteed holder buyback price per key in XLM, set on deprecation (#882). |
| `buybackExpiresAt` | `DateTime?` |  | Buyback window expiry; buybacks are rejected with 410 after this time (#882). |
| `reason` | `String?` |  | Reason for deprecation, set by an admin action or an indexed contract event. |
| `successorKeyId` | `String?` |  | Successor key designated to replace this one on deprecation, if any. |
| `sunsetFlaggedAt` | `DateTime?` |  | When the on-chain KeySunsetFlagged event was processed for this key (#931). Null while the key has not been flagged for sunset. |
| `cooldownLedgers` | `Int` | `@default(0)` | Buy cooldown between purchases by the same wallet, in ledgers (0 = no cooldown). |
| `category` | `String?` |  | Key category used by auto-invest rules for matching (optional). |
| `rating` | `Decimal?` | `@db.Decimal(3, 2)` | Key rating used by auto-invest rules for matching, 0.00-5.00 (optional). |
| `perks` | `Json?` |  |  |
| `followersCount` | `Int` | `@default(0)` |  |
| `curveMilestones` | `Json?` | `@map("curve_milestones")` | Graduated curve milestones configuration (#869). |
| `baseExponent` | `Int` | `@default(1) @map("base_exponent")` | Base curve exponent (#869). |
| `status` | `String` | `@default("Active")` | Lifecycle status of the creator key, e.g. Active or Deprecated (#872). |
| `relaunchCount` | `Int` | `@default(0)` |  |
| `createdAt` | `DateTime` | `@default(now())` |  |
| `updatedAt` | `DateTime` | `@updatedAt` |  |
| `user` | [`User`](#user) | `@relation(fields: [userId], references: [id], onDelete: Cascade)` |  |
| `priceSnapshot` | [`CreatorPriceSnapshot?`](#creatorpricesnapshot) |  |  |
| `priceHistory` | [`CreatorPriceHistory[]`](#creatorpricehistory) |  |  |
| `pendingPurchases` | [`PendingKeyPurchase[]`](#pendingkeypurchase) |  |  |
| `posts` | [`CreatorPost[]`](#creatorpost) |  |  |
| `announcements` | [`Announcement[]`](#announcement) |  |  |
| `followers` | [`Follow[]`](#follow) |  |  |
| `walletFollowers` | [`WalletCreatorFollow[]`](#walletcreatorfollow) |  |  |
| `relaunches` | [`CreatorKeyRelaunch[]`](#creatorkeyrelaunch) |  |  |
| `successor` | [`CreatorProfile?`](#creatorprofile) | `@relation("KeySuccessor", fields: [successorKeyId], references: [id], onDelete: SetNull)` |  |
| `supersededKeys` | [`CreatorProfile[]`](#creatorprofile) | `@relation("KeySuccessor")` |  |
| `socialMetadata` | [`CreatorSocialMetadata?`](#creatorsocialmetadata) |  |  |
| `socialMetadataEvents` | [`SocialMetadataEvent[]`](#socialmetadataevent) |  |  |
| `keyReports` | [`KeyReport[]`](#keyreport) |  |  |
| `verificationApplications` | [`VerificationApplication[]`](#verificationapplication) |  |  |
| `embedSettings` | [`EmbedSettings?`](#embedsettings) |  |  |
| `embedWeeklyLoads` | [`EmbedWeeklyLoad[]`](#embedweeklyload) |  |  |

**Model attributes**

- `@@index([userId])`
- `@@index([successorKeyId])`

### CreatorKeyRelaunch

| Field | Type | Attributes | Description |
| --- | --- | --- | --- |
| `id` | `String` | `@id @default(cuid())` |  |
| `creatorId` | `String` |  |  |
| `ledger` | `Int` |  |  |
| `txHash` | `String` |  |  |
| `timestamp` | `DateTime` |  |  |
| `configDiff` | `Json?` |  |  |
| `creator` | [`CreatorProfile`](#creatorprofile) | `@relation(fields: [creatorId], references: [id], onDelete: Cascade)` |  |

**Model attributes**

- `@@index([creatorId])`

### PendingKeyPurchase

| Field | Type | Attributes | Description |
| --- | --- | --- | --- |
| `id` | `String` | `@id @default(cuid())` |  |
| `creatorId` | `String` |  |  |
| `buyerAddress` | `String` |  |  |
| `memo` | `String` | `@unique` |  |
| `quantity` | `Decimal` |  |  |
| `status` | `String` | `@default("PENDING")` |  |
| `transactionHash` | `String?` |  |  |
| `settledAt` | `DateTime?` |  |  |
| `createdAt` | `DateTime` | `@default(now())` |  |
| `updatedAt` | `DateTime` | `@updatedAt` |  |
| `creator` | [`CreatorProfile`](#creatorprofile) | `@relation(fields: [creatorId], references: [id], onDelete: Cascade)` |  |

**Model attributes**

- `@@index([creatorId, status])`
- `@@index([buyerAddress, status])`

### CreatorPost

| Field | Type | Attributes | Description |
| --- | --- | --- | --- |
| `id` | `String` | `@id @default(cuid())` |  |
| `content` | `String` |  |  |
| `creatorId` | `String` |  |  |
| `createdAt` | `DateTime` | `@default(now())` |  |
| `updatedAt` | `DateTime` | `@updatedAt` |  |
| `creator` | [`CreatorProfile`](#creatorprofile) | `@relation(fields: [creatorId], references: [id], onDelete: Cascade)` |  |

**Model attributes**

- `@@index([creatorId, createdAt])`

## curve-update.prisma

[Schema source](../../prisma/schema/curve-update.prisma)

### CurveUpdate

Timelocked bonding-curve parameter update proposal indexed from Soroban.

| Field | Type | Attributes | Description |
| --- | --- | --- | --- |
| `id` | `String` | `@id @default(cuid())` |  |
| `keyId` | `String` |  |  |
| `proposalId` | `String` |  |  |
| `status` | `String` | `@default("pending")` | pending &#124; completed &#124; cancelled |
| `proposedParams` | `Json` |  |  |
| `eta` | `DateTime` |  |  |
| `proposedAt` | `DateTime` |  |  |
| `completedAt` | `DateTime?` |  |  |
| `outcome` | `String?` |  |  |
| `proposedTxHash` | `String` |  |  |
| `proposedEventIndex` | `Int` |  |  |
| `executedTxHash` | `String?` |  |  |
| `executedEventIndex` | `Int?` |  |  |
| `ledger` | `Int` |  |  |
| `createdAt` | `DateTime` | `@default(now())` |  |
| `updatedAt` | `DateTime` | `@updatedAt` |  |

**Model attributes**

- `@@unique([keyId, proposalId])`
- `@@unique([proposedTxHash, proposedEventIndex])`
- `@@unique([executedTxHash, executedEventIndex])`
- `@@index([keyId, status, eta])`
- `@@map("curve_updates")`

## dca.prisma

[Schema source](../../prisma/schema/dca.prisma)

### DcaPlan

| Field | Type | Attributes | Description |
| --- | --- | --- | --- |
| `id` | `String` | `@id @default(cuid())` |  |
| `wallet` | `String` |  |  |
| `keyId` | `String` |  |  |
| `amount` | `BigInt` |  |  |
| `frequency` | `String` |  | hourly &#124; daily &#124; weekly &#124; monthly |
| `nextRunAt` | `DateTime` |  |  |
| `budgetRemaining` | `BigInt` |  |  |
| `status` | `String` | `@default("active")` | active &#124; paused &#124; cancelled &#124; completed |
| `maxSlippageBps` | `Int` | `@default(100)` |  |
| `spendingAuth` | `String?` |  |  |
| `consecutiveFailures` | `Int` | `@default(0)` |  |
| `createdAt` | `DateTime` | `@default(now())` |  |
| `updatedAt` | `DateTime` | `@updatedAt` |  |
| `runs` | [`DcaRun[]`](#dcarun) |  |  |

**Model attributes**

- `@@index([wallet, status])`
- `@@index([status, nextRunAt])`
- `@@map("dca_plans")`

### DcaRun

| Field | Type | Attributes | Description |
| --- | --- | --- | --- |
| `id` | `String` | `@id @default(cuid())` |  |
| `planId` | `String` |  |  |
| `scheduledFor` | `DateTime` |  |  |
| `status` | `String` |  | executed &#124; skipped &#124; failed |
| `reason` | `String?` |  |  |
| `amountSpent` | `BigInt?` |  |  |
| `txHash` | `String?` |  |  |
| `txXdr` | `String?` |  |  |
| `createdAt` | `DateTime` | `@default(now())` |  |
| `plan` | [`DcaPlan`](#dcaplan) | `@relation(fields: [planId], references: [id], onDelete: Cascade)` |  |

**Model attributes**

- `@@unique([planId, scheduledFor])`
- `@@index([planId, createdAt])`
- `@@map("dca_runs")`

## disclosure.prisma

[Schema source](../../prisma/schema/disclosure.prisma)

### DisclosureVersion

| Field | Type | Attributes | Description |
| --- | --- | --- | --- |
| `id` | `String` | `@id @default(cuid())` |  |
| `version` | `String` | `@unique` |  |
| `textHash` | `String` |  |  |
| `contentUrl` | `String` |  |  |
| `isActive` | `Boolean` | `@default(true)` |  |
| `publishedBy` | `String?` |  |  |
| `publishedAt` | `DateTime` | `@default(now())` |  |
| `createdAt` | `DateTime` | `@default(now())` |  |
| `acceptances` | [`DisclosureAcceptance[]`](#disclosureacceptance) |  |  |

**Model attributes**

- `@@index([isActive, publishedAt(sort: Desc)])`
- `@@map("disclosure_versions")`

### DisclosureAcceptance

| Field | Type | Attributes | Description |
| --- | --- | --- | --- |
| `id` | `String` | `@id @default(cuid())` |  |
| `wallet` | `String` |  |  |
| `versionId` | `String` |  |  |
| `version` | `String` |  |  |
| `disclosureVersion` | [`DisclosureVersion`](#disclosureversion) | `@relation(fields: [versionId], references: [id], onDelete: Cascade)` |  |
| `acceptedAt` | `DateTime` | `@default(now())` |  |
| `ipHash` | `String` |  |  |
| `userAgentHash` | `String` |  |  |

**Model attributes**

- `@@unique([wallet, versionId])`
- `@@index([wallet, version])`
- `@@map("disclosure_acceptances")`

## dividend.prisma

[Schema source](../../prisma/schema/dividend.prisma)

### DividendDistribution

| Field | Type | Attributes | Description |
| --- | --- | --- | --- |
| `id` | `String` | `@id @default(cuid())` |  |
| `creatorId` | `String` |  |  |
| `distributionDate` | `DateTime` |  |  |
| `totalAmountXlm` | `Decimal` | `@db.Decimal(20, 7)` |  |
| `holderCount` | `Int` |  |  |
| `perKeyAmountXlm` | `Decimal` | `@db.Decimal(20, 7)` |  |
| `claimWindowStart` | `DateTime?` |  |  |
| `claimWindowEnd` | `DateTime?` |  |  |
| `chainSnapshotId` | `String?` |  |  |
| `ledger` | `Int` |  |  |
| `txHash` | `String` |  |  |
| `eventIndex` | `Int` | `@default(0)` |  |
| `createdAt` | `DateTime` | `@default(now())` |  |
| `claims` | [`DividendClaim[]`](#dividendclaim) |  |  |

**Model attributes**

- `@@unique([ledger, txHash, eventIndex])`
- `@@unique([creatorId, chainSnapshotId])`
- `@@index([creatorId])`
- `@@index([distributionDate(sort: Desc)])`
- `@@map("dividend_snapshots")`

### DividendClaim

| Field | Type | Attributes | Description |
| --- | --- | --- | --- |
| `id` | `String` | `@id @default(cuid())` |  |
| `distributionId` | `String` |  |  |
| `recipientAddress` | `String` |  |  |
| `amountXlm` | `Decimal` | `@db.Decimal(20, 7)` |  |
| `claimedAt` | `DateTime?` |  |  |
| `createdAt` | `DateTime` | `@default(now())` |  |
| `distribution` | [`DividendDistribution`](#dividenddistribution) | `@relation(fields: [distributionId], references: [id], onDelete: Cascade)` |  |

**Model attributes**

- `@@unique([distributionId, recipientAddress])`
- `@@index([recipientAddress])`
- `@@index([distributionId])`
- `@@map("dividend_claims")`

## dutch-auction.prisma

[Schema source](../../prisma/schema/dutch-auction.prisma)

### DutchAuction

Secondary-sale Dutch auction indexed from `auction_started`, `auction_filled` and `auction_cancelled` contract events. Prices fall linearly from `startPrice` to `floorPrice` over `durationLedgers`; the live price is computed on read, never stored.

| Field | Type | Attributes | Description |
| --- | --- | --- | --- |
| `id` | `String` | `@id` | Auction id emitted by the contract (not generated here). |
| `seller` | `String` |  |  |
| `keyId` | `String` |  |  |
| `quantity` | `Int` |  |  |
| `remaining` | `Int` |  |  |
| `startPrice` | `Decimal` | `@db.Decimal(36, 7)` |  |
| `floorPrice` | `Decimal` | `@db.Decimal(36, 7)` |  |
| `startLedger` | `Int` |  |  |
| `durationLedgers` | `Int` |  |  |
| `status` | `String` | `@default("open")` | open &#124; filled &#124; cancelled &#124; ended |
| `fillCount` | `Int` | `@default(0)` | Number of distinct fills applied; `ended` is only set while this is 0. |
| `startTxHash` | `String` |  |  |
| `startEventIndex` | `Int` |  |  |
| `createdAt` | `DateTime` | `@default(now())` |  |
| `updatedAt` | `DateTime` | `@updatedAt` |  |
| `fills` | [`DutchAuctionFill[]`](#dutchauctionfill) |  |  |

**Model attributes**

- `@@index([keyId, status, startLedger(sort: Desc)])`
- `@@index([status, startLedger(sort: Desc)])`
- `@@map("dutch_auctions")`

### DutchAuctionFill

One row per applied `auction_filled` event. The unique (txHash, eventIndex) pair is what makes replayed fill events a no-op.

| Field | Type | Attributes | Description |
| --- | --- | --- | --- |
| `id` | `String` | `@id @default(cuid())` |  |
| `auctionId` | `String` |  |  |
| `buyer` | `String?` |  |  |
| `quantity` | `Int` |  |  |
| `txHash` | `String` |  |  |
| `eventIndex` | `Int` |  |  |
| `ledger` | `Int` |  |  |
| `createdAt` | `DateTime` | `@default(now())` |  |
| `auction` | [`DutchAuction`](#dutchauction) | `@relation(fields: [auctionId], references: [id], onDelete: Cascade)` |  |

**Model attributes**

- `@@unique([txHash, eventIndex])`
- `@@index([auctionId, ledger])`
- `@@map("dutch_auction_fills")`

## early-incentive.prisma

[Schema source](../../prisma/schema/early-incentive.prisma)

### InvoiceEarlySlotEvent

Append-only log of EarlySlotFilled events. Slots filled is a count of these rows; the incentive configuration (total slots, bonus) is taken from the most recent event for the invoice. The unique chain position makes replays no-ops.

| Field | Type | Attributes | Description |
| --- | --- | --- | --- |
| `id` | `String` | `@id @default(cuid())` |  |
| `invoiceId` | `String` |  |  |
| `slotsTotal` | `Int` |  |  |
| `bonusBps` | `Int` |  |  |
| `investor` | `String?` |  |  |
| `txHash` | `String` |  |  |
| `eventIndex` | `Int` |  |  |
| `ledger` | `Int` |  |  |
| `occurredAt` | `DateTime` |  |  |
| `createdAt` | `DateTime` | `@default(now())` |  |

**Model attributes**

- `@@unique([txHash, eventIndex])`
- `@@index([invoiceId, ledger(sort: Desc), eventIndex(sort: Desc)])`
- `@@map("invoice_early_slot_events")`

## email-queue.prisma

[Schema source](../../prisma/schema/email-queue.prisma)

### EmailMessage

| Field | Type | Attributes | Description |
| --- | --- | --- | --- |
| `id` | `String` | `@id @default(cuid())` |  |
| `idempotencyKey` | `String` | `@unique` |  |
| `to` | `String` |  |  |
| `subject` | `String` |  |  |
| `text` | `String?` |  |  |
| `html` | `String?` |  |  |
| `attachments` | `Json?` |  |  |
| `status` | `EmailDeliveryStatus` | `@default(PENDING)` |  |
| `attempts` | `Int` | `@default(0)` |  |
| `maxAttempts` | `Int` | `@default(5)` |  |
| `nextAttemptAt` | `DateTime` | `@default(now())` |  |
| `lastError` | `String?` |  |  |
| `providerMessageId` | `String?` |  |  |
| `sentAt` | `DateTime?` |  |  |
| `createdAt` | `DateTime` | `@default(now())` |  |
| `updatedAt` | `DateTime` | `@updatedAt` |  |

**Model attributes**

- `@@index([status, nextAttemptAt])`
- `@@index([status, createdAt])`
- `@@map("email_messages")`

## embed.prisma

[Schema source](../../prisma/schema/embed.prisma)

### EmbedSettings

| Field | Type | Attributes | Description |
| --- | --- | --- | --- |
| `id` | `String` | `@id @default(cuid())` |  |
| `creatorId` | `String` | `@unique` |  |
| `enabled` | `Boolean` | `@default(true)` |  |
| `allowedDomains` | `String[]` | `@default([])` |  |
| `createdAt` | `DateTime` | `@default(now())` |  |
| `updatedAt` | `DateTime` | `@updatedAt` |  |
| `creator` | [`CreatorProfile`](#creatorprofile) | `@relation(fields: [creatorId], references: [id], onDelete: Cascade)` |  |

**Model attributes**

- `@@map("embed_settings")`

### EmbedWeeklyLoad

| Field | Type | Attributes | Description |
| --- | --- | --- | --- |
| `id` | `String` | `@id @default(cuid())` |  |
| `creatorId` | `String` |  |  |
| `weekStart` | `DateTime` |  |  |
| `count` | `Int` | `@default(0)` |  |
| `updatedAt` | `DateTime` | `@updatedAt` |  |
| `creator` | [`CreatorProfile`](#creatorprofile) | `@relation(fields: [creatorId], references: [id], onDelete: Cascade)` |  |

**Model attributes**

- `@@unique([creatorId, weekStart])`
- `@@index([creatorId, weekStart])`
- `@@map("embed_weekly_loads")`

## escrow-orders.prisma

[Schema source](../../prisma/schema/escrow-orders.prisma)

### EscrowOrder

| Field | Type | Attributes | Description |
| --- | --- | --- | --- |
| `id` | `String` | `@id` |  |
| `wallet` | `String` |  |  |
| `keyId` | `String` |  |  |
| `side` | `String` |  |  |
| `lockedAmount` | `String` |  |  |
| `limitPrice` | `String` |  |  |
| `status` | `String` | `@default("open")` |  |
| `expiryLedger` | `Int?` |  |  |
| `createdLedger` | `Int` |  |  |
| `updatedAt` | `DateTime` | `@updatedAt` |  |
| `fills` | [`EscrowFill[]`](#escrowfill) |  |  |

**Model attributes**

- `@@index([wallet, status])`
- `@@index([keyId, status])`
- `@@map("escrow_orders")`

### EscrowFill

| Field | Type | Attributes | Description |
| --- | --- | --- | --- |
| `id` | `String` | `@id` |  |
| `orderId` | `String` |  |  |
| `keeper` | `String` |  |  |
| `fillPrice` | `String` |  |  |
| `fillAmount` | `String` |  |  |
| `keeperReward` | `String` |  |  |
| `ledger` | `Int` |  |  |
| `recordedAt` | `DateTime` | `@default(now())` |  |
| `order` | [`EscrowOrder`](#escroworder) | `@relation(fields: [orderId], references: [id], onDelete: Cascade)` |  |

**Model attributes**

- `@@index([orderId])`
- `@@index([keeper])`
- `@@map("escrow_fills")`

## factory.prisma

[Schema source](../../prisma/schema/factory.prisma)

### FactoryDeployedKey

| Field | Type | Attributes | Description |
| --- | --- | --- | --- |
| `id` | `String` | `@id @default(cuid())` |  |
| `contractAddress` | `String` | `@unique` |  |
| `creatorWallet` | `String` |  |  |
| `keyId` | `String?` |  |  |
| `deployedAt` | `DateTime` |  |  |
| `txHash` | `String` |  |  |
| `eventIndex` | `Int` |  |  |
| `createdAt` | `DateTime` | `@default(now())` |  |

**Model attributes**

- `@@unique([txHash, eventIndex])`
- `@@index([creatorWallet])`

## feature-flags.prisma

[Schema source](../../prisma/schema/feature-flags.prisma)

### FeatureFlag

| Field | Type | Attributes | Description |
| --- | --- | --- | --- |
| `name` | `String` | `@id` |  |
| `enabled` | `Boolean` | `@default(false)` |  |
| `rules` | `Json` | `@default("{}")` |  |
| `updatedBy` | `String` |  |  |
| `updatedAt` | `DateTime` | `@updatedAt` |  |

**Model attributes**

- `@@map("feature_flags")`

## fee-schedule.prisma

[Schema source](../../prisma/schema/fee-schedule.prisma)

### FeeSchedule

| Field | Type | Attributes | Description |
| --- | --- | --- | --- |
| `keyId` | `String` | `@id` |  |
| `startBps` | `Int` |  |  |
| `floorBps` | `Int` |  |  |
| `decayLedgers` | `Int` |  |  |
| `startLedger` | `Int` |  |  |
| `locked` | `Boolean` | `@default(false)` |  |
| `updatedAt` | `DateTime` | `@updatedAt` |  |

**Model attributes**

- `@@map("fee_schedules")`

## flash-loan-guard.prisma

[Schema source](../../prisma/schema/flash-loan-guard.prisma)

### FlashLoanViolation

One indexed FlashLoanGuardTriggered contract event.

| Field | Type | Attributes | Description |
| --- | --- | --- | --- |
| `id` | `String` | `@id @default(cuid())` |  |
| `walletAddress` | `String` |  |  |
| `keyId` | `String?` |  | Key the exploit attempt targeted, when the event carries one. |
| `ledger` | `Int` |  |  |
| `txHash` | `String` |  |  |
| `eventIndex` | `Int` |  |  |
| `occurredAt` | `DateTime` |  | When the attempt happened on-chain. |
| `clearedAt` | `DateTime?` |  | Set once the violation ages past the cooldown window; cleared rows no longer count towards the violation frequency / threshold. |
| `createdAt` | `DateTime` | `@default(now())` |  |

**Model attributes**

- `@@unique([txHash, eventIndex])`
- `@@index([walletAddress, occurredAt])`
- `@@index([occurredAt])`
- `@@index([clearedAt])`
- `@@map("flash_loan_violations")`

### FlashLoanGuardStatus

Per-wallet flash loan guard state: violation frequency, alert and suspension status. One row per wallet, upserted as violations arrive.

| Field | Type | Attributes | Description |
| --- | --- | --- | --- |
| `id` | `String` | `@id @default(cuid())` |  |
| `walletAddress` | `String` | `@unique` |  |
| `violationCount` | `Int` | `@default(0)` | Number of uncleared violations inside the cooldown window. |
| `lastViolationAt` | `DateTime?` |  |  |
| `alertedAt` | `DateTime?` |  | Last time the threshold breach alert fired. |
| `alertCount` | `Int` | `@default(0)` |  |
| `lastAlertedViolationCount` | `Int` | `@default(0)` | Violation count at the time of the last alert, so each new violation above the threshold alerts exactly once. |
| `autoSuspended` | `Boolean` | `@default(false)` |  |
| `suspendedAt` | `DateTime?` |  |  |
| `suspensionExpiresAt` | `DateTime?` |  | Null when the suspension is indefinite (lifted once violations age out). |
| `liftedAt` | `DateTime?` |  |  |
| `liftedBy` | `String?` |  |  |
| `createdAt` | `DateTime` | `@default(now())` |  |
| `updatedAt` | `DateTime` | `@updatedAt` |  |

**Model attributes**

- `@@index([violationCount])`
- `@@index([alertedAt])`
- `@@index([suspendedAt])`
- `@@map("flash_loan_guard_statuses")`

## follow.prisma

[Schema source](../../prisma/schema/follow.prisma)

### Follow

| Field | Type | Attributes | Description |
| --- | --- | --- | --- |
| `id` | `String` | `@id @default(cuid())` |  |
| `followerAddress` | `String` |  |  |
| `creatorId` | `String` |  |  |
| `createdAt` | `DateTime` | `@default(now())` |  |
| `creator` | [`CreatorProfile`](#creatorprofile) | `@relation(fields: [creatorId], references: [id], onDelete: Cascade)` |  |

**Model attributes**

- `@@unique([followerAddress, creatorId])`
- `@@index([creatorId])`
- `@@index([followerAddress])`

### WalletCreatorFollow

Wallet-to-creator follow relationships (distinct from the creator follower graph tracked by `Follow`). Backed by the `wallet_creator_follows` table created by the add_wallet_creator_follows migration.

| Field | Type | Attributes | Description |
| --- | --- | --- | --- |
| `id` | `String` | `@id @default(cuid())` |  |
| `walletAddress` | `String` |  |  |
| `creatorId` | `String` |  |  |
| `createdAt` | `DateTime` | `@default(now())` |  |
| `creator` | [`CreatorProfile`](#creatorprofile) | `@relation(fields: [creatorId], references: [id], onDelete: Cascade)` |  |

**Model attributes**

- `@@unique([walletAddress, creatorId])`
- `@@index([creatorId])`
- `@@index([walletAddress])`
- `@@map("wallet_creator_follows")`

## follower.prisma

[Schema source](../../prisma/schema/follower.prisma)

### FollowerCounterShard

| Field | Type | Attributes | Description |
| --- | --- | --- | --- |
| `id` | `String` | `@id @default(cuid())` |  |
| `creatorWallet` | `String` |  |  |
| `nodeId` | `String` |  |  |
| `increments` | `BigInt` | `@default(0)` |  |
| `decrements` | `BigInt` | `@default(0)` |  |
| `updatedAt` | `DateTime` | `@updatedAt` |  |

**Model attributes**

- `@@unique([creatorWallet, nodeId])`
- `@@index([creatorWallet])`
- `@@map("follower_counter_shards")`

### FollowEvent

| Field | Type | Attributes | Description |
| --- | --- | --- | --- |
| `id` | `String` | `@id @default(cuid())` |  |
| `followerWallet` | `String` |  |  |
| `creatorWallet` | `String` |  |  |
| `direction` | `FollowDirection` |  |  |
| `createdAt` | `DateTime` | `@default(now())` |  |

**Model attributes**

- `@@unique([followerWallet, creatorWallet])`
- `@@index([creatorWallet])`
- `@@map("follow_events")`

## freeze.prisma

[Schema source](../../prisma/schema/freeze.prisma)

### KeyFreeze

prisma/schema/freeze.prisma

| Field | Type | Attributes | Description |
| --- | --- | --- | --- |
| `id` | `String` | `@id @default(cuid())` |  |
| `keyId` | `String` | `@unique` | matches KeyOwnership.creatorId (the "key" identifier in this repo) |
| `isFrozen` | `Boolean` | `@default(false)` |  |
| `reason` | `String?` |  |  |
| `expiryTimestamp` | `DateTime?` |  |  |
| `frozenAt` | `DateTime?` |  |  |
| `frozenBy` | `String?` |  |  |
| `unfrozenAt` | `DateTime?` |  |  |
| `proposalId` | `String?` |  |  |
| `updatedAt` | `DateTime` | `@updatedAt` |  |
| `createdAt` | `DateTime` | `@default(now())` |  |

**Model attributes**

- `@@index([isFrozen])`
- `@@map("key_freeze_status")`

### FreezeEvent

| Field | Type | Attributes | Description |
| --- | --- | --- | --- |
| `id` | `String` | `@id @default(cuid())` |  |
| `keyId` | `String` |  |  |
| `eventType` | `String` |  | FREEZE &#124; UNFREEZE &#124; PROPOSAL_CREATED |
| `ledger` | `BigInt` |  |  |
| `txHash` | `String` |  |  |
| `eventIndex` | `Int` |  |  |
| `payload` | `Json` |  |  |
| `createdAt` | `DateTime` | `@default(now())` |  |

**Model attributes**

- `@@unique([txHash, eventIndex])`
- `@@index([keyId, ledger])`
- `@@index([ledger])`

## governance-delegation.prisma

[Schema source](../../prisma/schema/governance-delegation.prisma)

### VoteDelegation

| Field | Type | Attributes | Description |
| --- | --- | --- | --- |
| `id` | `String` | `@id @default(cuid())` |  |
| `delegatorWallet` | `String` |  | Wallet that is delegating its vote weight. |
| `keyId` | `String` |  | Creator key scope this delegation applies to. A wallet may hold different keys and delegate each independently. |
| `delegateeWallet` | `String` |  | Wallet receiving the delegated weight. |
| `isActive` | `Boolean` | `@default(true)` | False once a DelegationRevoked event has been processed. |
| `ledger` | `Int` |  | Ledger of the most recent state-changing event (set or revoke). |
| `transactionIndex` | `Int?` |  | Transaction and event positions within the ledger. |
| `eventIndex` | `Int` | `@default(-1)` |  |
| `txHash` | `String` |  | Transaction hash of the most recent state-changing event. Used as an optimistic concurrency guard so out-of-order replays cannot clobber a newer state with an older one. |
| `occurredAt` | `DateTime` |  | On-chain timestamp of the most recent state-changing event. |
| `createdAt` | `DateTime` | `@default(now())` |  |
| `updatedAt` | `DateTime` | `@updatedAt` |  |

**Model attributes**

- `@@unique([delegatorWallet, keyId])`
- `@@index([delegateeWallet, isActive])`
- `@@index([delegatorWallet])`
- `@@index([keyId, isActive])`
- `@@map("vote_delegations")`

### VoteDelegationHistory

Append-only log of every delegation change event. One row per DelegationSet or DelegationRevoked contract event.

| Field | Type | Attributes | Description |
| --- | --- | --- | --- |
| `id` | `String` | `@id @default(cuid())` |  |
| `delegatorWallet` | `String` |  |  |
| `keyId` | `String` |  |  |
| `delegateeWallet` | `String?` |  | For DelegationSet events; null for DelegationRevoked entries. |
| `action` | `String` |  | 'set' &#124; 'revoked' |
| `ledger` | `Int` |  |  |
| `txHash` | `String` |  |  |
| `eventIndex` | `Int` |  |  |
| `transactionIndex` | `Int?` |  |  |
| `occurredAt` | `DateTime` |  |  |
| `createdAt` | `DateTime` | `@default(now())` |  |

**Model attributes**

- `@@unique([txHash, eventIndex])`
- `@@index([delegatorWallet, occurredAt(sort: Desc)])`
- `@@index([delegateeWallet, occurredAt(sort: Desc)])`
- `@@index([keyId])`
- `@@map("vote_delegation_history")`

## governance.prisma

[Schema source](../../prisma/schema/governance.prisma)

### GovernanceProposal

| Field | Type | Attributes | Description |
| --- | --- | --- | --- |
| `id` | `String` | `@id @default(cuid())` |  |
| `keyId` | `String` |  |  |
| `proposalId` | `String` |  |  |
| `title` | `String` |  |  |
| `options` | `Json` |  | string[] of option labels |
| `totalVotingWeight` | `String` | `@default("0")` |  |
| `results` | `Json` |  | { [option: string]: string } option -&gt; weight |
| `snapshotLedger` | `Int` |  |  |
| `snapshotTotalWeight` | `String` | `@default("0")` | Total eligible voting weight captured at the snapshot block (#878). Sum of every wallet's staked balance for the key at proposal creation. |
| `quorumBps` | `Int` | `@default(3000)` | Quorum threshold in basis points of snapshotTotalWeight (#878). 3000 = 30% of the snapshot's staked weight must participate. |
| `expiresAt` | `DateTime` |  |  |
| `closedAt` | `DateTime?` |  |  |
| `executedAt` | `DateTime?` |  | Execution timestamp, set when ProposalExecuted is indexed (#governance). |
| `status` | `String` | `@default("active")` | active &#124; passed &#124; failed &#124; quorum_not_met &#124; executed |
| `escalationCount` | `Int` | `@default(0)` | Escalation tracking (#935), synced from ProposalExtended contract events. |
| `originalDeadline` | `DateTime?` |  |  |
| `extendedDeadline` | `DateTime?` |  |  |
| `maxEscalations` | `Int` | `@default(3)` |  |
| `escalatedAt` | `DateTime?` |  |  |
| `createdAt` | `DateTime` | `@default(now())` |  |
| `updatedAt` | `DateTime` | `@updatedAt` |  |

**Model attributes**

- `@@unique([keyId, proposalId])`
- `@@index([keyId, status])`
- `@@index([keyId, expiresAt])`
- `@@index([escalationCount, status])`

### GovernanceEscalationEventLog

| Field | Type | Attributes | Description |
| --- | --- | --- | --- |
| `id` | `String` | `@id @default(cuid())` |  |
| `keyId` | `String` |  |  |
| `proposalId` | `String` |  |  |
| `ledger` | `Int?` |  |  |
| `txHash` | `String` |  |  |
| `eventIndex` | `Int` |  |  |
| `createdAt` | `DateTime` | `@default(now())` |  |

**Model attributes**

- `@@unique([txHash, eventIndex])`
- `@@index([keyId, proposalId])`

### PauseProposal

| Field | Type | Attributes | Description |
| --- | --- | --- | --- |
| `id` | `String` | `@id @default(cuid())` |  |
| `proposalId` | `String` | `@unique` |  |
| `keyId` | `String` |  |  |
| `proposerWallet` | `String` |  |  |
| `approverWallet` | `String?` |  |  |
| `txHash` | `String?` |  |  |
| `status` | `String` | `@default("pending")` | pending &#124; executed &#124; rejected &#124; cancelled |
| `createdAt` | `DateTime` | `@default(now())` |  |
| `executedAt` | `DateTime?` |  |  |

**Model attributes**

- `@@index([keyId, status])`
- `@@index([proposerWallet])`
- `@@map("pause_proposals")`

### GovernanceVotingSnapshot

Per-wallet voting weight frozen at proposal creation (#878).  The server cannot reconstruct historical staked balances, so the snapshot is captured at creation time against the proposal's snapshot block: each wallet's staked balance for the key is summed and stored here. Votes read their weight from this row, so holdings moved after creation cannot change a vote's weight.

| Field | Type | Attributes | Description |
| --- | --- | --- | --- |
| `id` | `String` | `@id @default(cuid())` |  |
| `keyId` | `String` |  |  |
| `proposalId` | `String` |  |  |
| `wallet` | `String` |  |  |
| `weight` | `Decimal` | `@db.Decimal(30, 7) @default(0)` | Staked balance of `wallet` for `keyId` at the snapshot block. |
| `createdAt` | `DateTime` | `@default(now())` |  |

**Model attributes**

- `@@unique([keyId, proposalId, wallet])`
- `@@index([keyId, proposalId])`
- `@@map("governance_voting_snapshots")`

### GovernanceVote

| Field | Type | Attributes | Description |
| --- | --- | --- | --- |
| `id` | `String` | `@id @default(cuid())` |  |
| `keyId` | `String` |  |  |
| `proposalId` | `String` |  |  |
| `voter` | `String` |  |  |
| `optionIndex` | `Int` |  |  |
| `weight` | `Decimal` | `@default(0)` |  |
| `status` | `String` | `@default("pending")` | Voting records are written as `pending` and only folded into the proposal tally once the cast_vote transaction is confirmed; `txHash` is set when it lands. pending &#124; confirmed |
| `txHash` | `String?` |  |  |
| `createdAt` | `DateTime` | `@default(now())` |  |

**Model attributes**

- `@@unique([keyId, proposalId, voter])`
- `@@index([keyId, proposalId])`
- `@@map("proposal_votes")`

### ProposalSnapshotVote

Signed for/against/abstain vote weighted by the wallet's key balance at the proposal's snapshot ledger (#1528).  Kept apart from `proposal_votes`, whose weights come from staked balances or current holdings and must not be summed with snapshot key balances.

| Field | Type | Attributes | Description |
| --- | --- | --- | --- |
| `id` | `String` | `@id @default(cuid())` |  |
| `proposalId` | `String` |  | GovernanceProposal.id of the proposal voted on. |
| `wallet` | `String` |  |  |
| `vote` | `String` |  | for &#124; against &#124; abstain |
| `weight` | `Decimal` | `@db.Decimal(20, 7)` | Key balance of `wallet` at `snapshotLedger`. |
| `snapshotLedger` | `Int` |  |  |
| `signature` | `String` |  | Base64 Ed25519 signature authorising the vote, kept for audit. |
| `createdAt` | `DateTime` | `@default(now())` |  |

**Model attributes**

- `@@unique([proposalId, wallet])`
- `@@map("proposal_snapshot_votes")`

### TimelockProposal

| Field | Type | Attributes | Description |
| --- | --- | --- | --- |
| `id` | `String` | `@id @default(cuid())` |  |
| `proposalId` | `String` | `@unique` |  |
| `changeType` | `String` |  |  |
| `payload` | `Json` |  |  |
| `executionNotBefore` | `DateTime` |  |  |
| `status` | `String` | `@default("pending")` | pending &#124; executed &#124; cancelled |
| `createdAt` | `DateTime` | `@default(now())` |  |
| `executedAt` | `DateTime?` |  |  |

**Model attributes**

- `@@index([status])`
- `@@map("timelock_proposals")`

### GovernanceEvent

Append-only feed of privileged protocol configuration changes.

| Field | Type | Attributes | Description |
| --- | --- | --- | --- |
| `id` | `String` | `@id @default(cuid())` |  |
| `type` | `String` |  |  |
| `actor` | `String` |  |  |
| `target` | `String?` |  |  |
| `payload` | `Json` |  |  |
| `ledger` | `Int?` |  |  |
| `txHash` | `String` |  |  |
| `eventIndex` | `Int` |  |  |
| `createdAt` | `DateTime` | `@default(now())` |  |

**Model attributes**

- `@@unique([txHash, eventIndex])`
- `@@index([type, ledger])`
- `@@index([createdAt])`

## holding-snapshot.prisma

[Schema source](../../prisma/schema/holding-snapshot.prisma)

### WalletHoldingSnapshot

| Field | Type | Attributes | Description |
| --- | --- | --- | --- |
| `id` | `String` | `@id @default(cuid())` |  |
| `ownerAddress` | `String` |  | Wallet address whose balance changed. Indexer/api trade paths write the post-trade balance for the wallet that bought or sold. |
| `creatorId` | `String` |  | Key ID — the CreatorProfile this balance belongs to. |
| `balance` | `Decimal` | `@default(0)` | Balance of this holding immediately after the trade that produced it. |
| `recordedAt` | `DateTime` | `@default(now())` | When the trade that produced this balance occurred. |

**Model attributes**

- `@@index([ownerAddress, recordedAt])`
- `@@index([ownerAddress, creatorId, recordedAt])`
- `@@map("wallet_holding_snapshots")`

## indexer.prisma

[Schema source](../../prisma/schema/indexer.prisma)

### IngestedEvent

One row per ingested chain event, stamped with the ledger sequence and ledger hash it was observed in (#724).  Written by the reorg-aware ingestion entry point (`ingestLedger`) so a ledger rollback can identify exactly which events to mark REORGED and reverse, and so re-ingestion after a rollback is auditable.

| Field | Type | Attributes | Description |
| --- | --- | --- | --- |
| `id` | `String` | `@id @default(cuid())` |  |
| `ledgerSequence` | `Int` |  | Ledger sequence the event was ingested in. |
| `ledgerHash` | `String` |  | Hash of the ledger the event was ingested in. |
| `txHash` | `String` |  | On-chain transaction hash (dedup key with eventIndex). |
| `eventIndex` | `Int` |  | Index of the event within its transaction. |
| `eventType` | `String` |  | Domain event type (e.g. KEY_BOUGHT, KEY_SOLD). |
| `actor` | `String?` |  | Wallet that performed the action, when applicable. |
| `creatorId` | `String?` |  | Creator/key the event applies to, when applicable. |
| `amount` | `String?` |  | Key quantity the event moved, as a decimal string, when applicable. |
| `priceStroops` | `String?` |  | Per-key trade price in stroops, as a decimal string, when applicable. |
| `tradeAt` | `DateTime?` |  | Trade timestamp carried by the event, when applicable. |
| `status` | `IngestedEventStatus` | `@default(CONFIRMED)` |  |
| `reorgedAt` | `DateTime?` |  | Set when a reorg rolled this event back. |
| `createdAt` | `DateTime` | `@default(now())` |  |

**Model attributes**

- `@@unique([txHash, eventIndex, createdAt], name: "txHash_eventIndex")`
- `@@index([ledgerSequence])`
- `@@index([status])`
- `@@index([creatorId])`
- `@@index([creatorId, createdAt])`
- `@@index([createdAt])`
- `@@map("ingested_events")`

### IndexerDLQ

Dead-letter queue (DLQ) for failed indexing jobs. Jobs are moved here after exhausting all retry attempts in the live indexer. This provides a persistent record of failures that require manual intervention or architectural fixes before reprocessing.

| Field | Type | Attributes | Description |
| --- | --- | --- | --- |
| `id` | `String` | `@id @default(cuid())` |  |
| `jobType` | `String` |  | The type of event or job that failed (e.g. "CREATOR_REGISTERED") |
| `payload` | `Json` |  | Original payload or event data that caused the failure |
| `retryCount` | `Int` | `@default(0)` | Total number of retry attempts before being moved to DLQ |
| `failureReason` | `String` |  | Human-readable reason for the final failure |
| `errorDetails` | `String?` |  | Optional stack trace or detailed error log |
| `replayCount` | `Int` | `@default(0)` | Replay tracking (#1341). Every replay attempt bumps replayCount and records lastReplayAt / lastReplayOutcome. replayedAt is set only when a replay succeeds; a row with replayedAt set is never replayed again and is excluded from the live DLQ depth. |
| `lastReplayAt` | `DateTime?` |  |  |
| `lastReplayOutcome` | `String?` |  |  |
| `replayedAt` | `DateTime?` |  |  |
| `createdAt` | `DateTime` | `@default(now())` | When the job was moved to DLQ |
| `updatedAt` | `DateTime` | `@updatedAt` |  |

**Model attributes**

- `@@index([jobType])`

## invoice-protocol.prisma

[Schema source](../../prisma/schema/invoice-protocol.prisma)

### InvoiceProtocolCursor

Separate cursor for worker streams filtered to the invoice contracts.

| Field | Type | Attributes | Description |
| --- | --- | --- | --- |
| `id` | `Int` | `@id @default(1)` |  |
| `ledger` | `Int` |  |  |
| `cursor` | `String` |  |  |
| `updatedAt` | `DateTime` | `@updatedAt` |  |

**Model attributes**

- `@@map("invoice_protocol_cursor")`

### InvoiceProtocolEvent

Immutable event journal and replayable projections for the invoice protocol.

| Field | Type | Attributes | Description |
| --- | --- | --- | --- |
| `id` | `String` | `@id` |  |
| `contractId` | `String` |  |  |
| `txHash` | `String` |  |  |
| `eventIndex` | `Int` |  |  |
| `transactionIndex` | `Int` |  |  |
| `ledger` | `Int` |  |  |
| `eventType` | `String` |  |  |
| `entityKey` | `String` |  |  |
| `timestamp` | `DateTime` |  |  |
| `payload` | `Json` |  |  |

**Model attributes**

- `@@unique([contractId, txHash, eventIndex])`
- `@@index([entityKey, ledger, transactionIndex, eventIndex])`
- `@@index([eventType, entityKey, timestamp])`
- `@@map("invoice_protocol_events")`

### IssuerScore

| Field | Type | Attributes | Description |
| --- | --- | --- | --- |
| `wallet` | `String` | `@id` |  |
| `score` | `Int` |  |  |
| `tier` | `String` |  |  |
| `lastEventId` | `String` |  |  |
| `lastUpdated` | `DateTime` |  |  |

**Model attributes**

- `@@map("issuer_scores")`

### FraudReport

| Field | Type | Attributes | Description |
| --- | --- | --- | --- |
| `reportId` | `String` |  |  |
| `invoiceId` | `String` |  |  |
| `reporter` | `String` |  |  |
| `evidenceHash` | `String` |  |  |
| `notes` | `String?` |  |  |
| `status` | `String` |  |  |
| `resolution` | `String?` |  |  |
| `resolutionNotes` | `String?` |  |  |
| `submittedAt` | `DateTime` |  |  |
| `resolvedAt` | `DateTime?` |  |  |

**Model attributes**

- `@@id([invoiceId, reportId])`
- `@@index([invoiceId, submittedAt, reportId])`
- `@@index([invoiceId, status])`
- `@@map("fraud_reports")`

### TimelockChange

| Field | Type | Attributes | Description |
| --- | --- | --- | --- |
| `proposalId` | `String` | `@id` |  |
| `target` | `String` |  |  |
| `function` | `String` |  |  |
| `params` | `Json` |  |  |
| `eta` | `DateTime` |  |  |
| `status` | `String` |  |  |
| `outcome` | `String?` |  |  |
| `proposedAt` | `DateTime` |  |  |
| `completedAt` | `DateTime?` |  |  |

**Model attributes**

- `@@index([status, proposedAt, proposalId])`
- `@@map("timelock_changes")`

### TransferRestrictionEvent

| Field | Type | Attributes | Description |
| --- | --- | --- | --- |
| `id` | `String` | `@id` |  |
| `invoiceId` | `String` |  |  |
| `fromWallet` | `String` |  |  |
| `toWallet` | `String` |  |  |
| `reason` | `String` |  |  |
| `restrictionType` | `String` |  |  |
| `ledger` | `Int` |  |  |
| `txHash` | `String` |  |  |
| `eventIndex` | `Int` |  |  |
| `timestamp` | `DateTime` |  |  |

**Model attributes**

- `@@index([invoiceId, timestamp, id])`
- `@@map("transfer_restriction_events")`

### InvoiceLimitOrder

The immutable signed envelope enforces the price limit on chain. A worker may retry an interrupted submission using exactly the same envelope/hash.

| Field | Type | Attributes | Description |
| --- | --- | --- | --- |
| `id` | `String` | `@id @default(cuid())` |  |
| `invoiceId` | `String` |  |  |
| `fromWallet` | `String` |  |  |
| `buyerWallet` | `String` |  |  |
| `limitPrice` | `String` |  |  |
| `transactionXdr` | `String` |  |  |
| `txHash` | `String` | `@unique` |  |
| `status` | `String` | `@default("PENDING")` |  |
| `leaseUntil` | `DateTime?` |  |  |
| `leaseToken` | `String?` |  |  |
| `createdAt` | `DateTime` | `@default(now())` |  |
| `updatedAt` | `DateTime` | `@updatedAt` |  |

**Model attributes**

- `@@index([invoiceId, status, createdAt])`
- `@@map("invoice_limit_orders")`

### SecondaryTradePrice

| Field | Type | Attributes | Description |
| --- | --- | --- | --- |
| `id` | `String` | `@id` |  |
| `invoiceId` | `String` |  |  |
| `price` | `String` |  |  |
| `amount` | `String` |  |  |
| `timestamp` | `DateTime` |  |  |
| `ledger` | `Int` |  |  |
| `transactionIndex` | `Int` |  |  |
| `txHash` | `String` |  |  |
| `eventIndex` | `Int` |  |  |

**Model attributes**

- `@@unique([txHash, eventIndex])`
- `@@index([invoiceId, timestamp, ledger, transactionIndex, eventIndex, id])`
- `@@map("secondary_trade_prices")`

## invoice.prisma

[Schema source](../../prisma/schema/invoice.prisma)

### Invoice

| Field | Type | Attributes | Description |
| --- | --- | --- | --- |
| `id` | `String` | `@id @default(cuid())` |  |
| `sellerWallet` | `String` |  |  |
| `amount` | `Decimal` | `@default(0)` |  |
| `currency` | `String` | `@default("USDC")` |  |
| `status` | `String` | `@default("PENDING")` |  |
| `statusUpdatedAt` | `DateTime` | `@default(now())` |  |
| `rate` | `Decimal?` |  |  |
| `maturityDate` | `DateTime?` |  |  |
| `riskRating` | `String?` |  |  |
| `fundingProgress` | `Decimal?` | `@default(0)` |  |
| `createdAt` | `DateTime` | `@default(now())` |  |
| `updatedAt` | `DateTime` | `@updatedAt` |  |
| `watchlists` | [`InvestorWatchlist[]`](#investorwatchlist) |  |  |

**Model attributes**

- `@@index([sellerWallet])`
- `@@index([status])`

### InstalmentPayment

Instalment payment schedule indexed from InstalmentPaid contract events (#1177).  - One row per (invoiceId, instalmentNumber); the InstalmentPaid event both defines the instalment (amount, dueDate) and records its payment (paidAt, txHash, ledger). Replays and overlapping ingestion windows are idempotent because the upsert is keyed on the schedule identity rather than the event. - `paidAt` is null until the instalment is paid, so paid / pending / overdue status is derived at request time from `paidAt` and `dueDate`. - `invoiceId` is intentionally NOT a foreign key: an event can arrive before the invoice itself has been indexed, and a FK would reject it, leaving a permanent gap in the schedule.

| Field | Type | Attributes | Description |
| --- | --- | --- | --- |
| `id` | `String` | `@id @default(cuid())` |  |
| `invoiceId` | `String` |  |  |
| `instalmentNumber` | `Int` |  | 1-based position of the instalment within the invoice schedule. |
| `amount` | `Decimal` | `@default(0)` | Amount due for this instalment. |
| `dueDate` | `DateTime` |  | When the instalment is due (from the event / schedule). |
| `paidAt` | `DateTime?` |  | When the instalment was paid; null while unpaid. |
| `txHash` | `String?` |  | Transaction that settled the instalment; null while unpaid. |
| `ledger` | `Int?` |  | Ledger the payment was observed in; null while unpaid. |
| `eventIndex` | `Int?` |  | Event position within the transaction; null while unpaid. |
| `createdAt` | `DateTime` | `@default(now())` |  |
| `updatedAt` | `DateTime` | `@updatedAt` |  |

**Model attributes**

- `@@unique([invoiceId, instalmentNumber])`
- `@@index([invoiceId, dueDate])`
- `@@map("instalment_payments")`

## issuer-verification.prisma

[Schema source](../../prisma/schema/issuer-verification.prisma)

### IssuerVerificationEvent

Append-only log of verification events. The unique chain position makes replays no-ops, so IssuerVerification only changes for newly seen events.

| Field | Type | Attributes | Description |
| --- | --- | --- | --- |
| `id` | `String` | `@id @default(cuid())` |  |
| `wallet` | `String` |  |  |
| `eventType` | `String` |  |  |
| `tier` | `String?` |  |  |
| `expiresAt` | `DateTime?` |  |  |
| `txHash` | `String` |  |  |
| `eventIndex` | `Int` |  |  |
| `ledger` | `Int` |  |  |
| `occurredAt` | `DateTime` |  |  |
| `createdAt` | `DateTime` | `@default(now())` |  |

**Model attributes**

- `@@unique([txHash, eventIndex])`
- `@@index([wallet, occurredAt(sort: Desc)])`
- `@@map("issuer_verification_events")`

### IssuerVerification

Current verification status per issuer wallet, derived from the event log.

| Field | Type | Attributes | Description |
| --- | --- | --- | --- |
| `wallet` | `String` | `@id` |  |
| `isVerified` | `Boolean` | `@default(false)` |  |
| `tier` | `String?` |  |  |
| `expiresAt` | `DateTime?` |  |  |
| `lastLedger` | `Int` |  |  |
| `updatedAt` | `DateTime` | `@updatedAt` |  |

**Model attributes**

- `@@index([isVerified, expiresAt])`
- `@@map("issuer_verification")`

## key-allowlist.prisma

[Schema source](../../prisma/schema/key-allowlist.prisma)

### KeyAllowlistEntry

Early-access allowlist entry for a creator key (#1246). Admins add entries individually or in bulk via CSV import.

| Field | Type | Attributes | Description |
| --- | --- | --- | --- |
| `id` | `String` | `@id @default(cuid())` |  |
| `creatorId` | `String` |  |  |
| `address` | `String` |  |  |
| `cap` | `Int?` |  | Optional purchase cap for this address (null = no cap). |
| `createdAt` | `DateTime` | `@default(now())` |  |
| `updatedAt` | `DateTime` | `@updatedAt` |  |

**Model attributes**

- `@@unique([creatorId, address])`
- `@@index([creatorId])`

## key-bundle.prisma

[Schema source](../../prisma/schema/key-bundle.prisma)

### KeyBundle

Off-chain bundle offer and its single atomic settlement transaction.

| Field | Type | Attributes | Description |
| --- | --- | --- | --- |
| `id` | `String` | `@id @default(cuid())` |  |
| `keyIds` | `String[]` |  |  |
| `creatorWallet` | `String` |  |  |
| `discountBps` | `Int` |  |  |
| `expiryAt` | `DateTime` |  |  |
| `status` | `String` | `@default("active")` |  |
| `buyerWallet` | `String?` |  |  |
| `txHash` | `String?` | `@unique` |  |
| `purchaseValidFrom` | `DateTime?` |  |  |
| `purchaseValidUntil` | `DateTime?` |  |  |
| `purchasedAt` | `DateTime?` |  |  |
| `createdAt` | `DateTime` | `@default(now())` |  |

**Model attributes**

- `@@index([status, expiryAt])`

## key-collaboration.prisma

[Schema source](../../prisma/schema/key-collaboration.prisma)

### KeyCoCreator

Active + historical co-creator roster per key (#1139).

| Field | Type | Attributes | Description |
| --- | --- | --- | --- |
| `id` | `String` | `@id @default(cuid())` |  |
| `keyId` | `String` |  | Key ID (CreatorProfile.id) the co-creator belongs to. |
| `wallet` | `String` |  | Stellar address (G...) of the co-creator. |
| `role` | `String` | `@default("co_creator")` | Role label served by GET /keys/:key_id/co-creators. |
| `shareBps` | `Int?` |  | On-chain revenue share in basis points (CoCreatorSet.split_bps). |
| `active` | `Boolean` | `@default(true)` | false after CoCreatorRemoved; excluded from the active roster list. |
| `addedAt` | `DateTime` | `@default(now())` |  |
| `removedAt` | `DateTime?` |  |  |
| `ledger` | `Int?` |  | Position of the last applied event; older events are ignored. |
| `eventIndex` | `Int?` |  |  |
| `txHash` | `String?` |  |  |
| `updatedAt` | `DateTime` | `@updatedAt` |  |

**Model attributes**

- `@@unique([keyId, wallet])`
- `@@index([keyId, active])`
- `@@map("key_cocreators")`

### KeyTip

One row per indexed TipSent event (#1132).

| Field | Type | Attributes | Description |
| --- | --- | --- | --- |
| `id` | `String` | `@id @default(cuid())` |  |
| `keyId` | `String` |  | Key ID (CreatorProfile.id) that received the tip. |
| `tipper` | `String` |  | Stellar address of the tipper. |
| `anonymous` | `Boolean` | `@default(false)` | Anonymous tips hide their sender in all public tip responses. |
| `amount` | `Decimal` | `@db.Decimal(20, 7)` | Tip amount in XLM (converted from stroops). |
| `messageHash` | `String?` |  | IPFS CID of the tip message, when one was attached. |
| `ledger` | `Int?` |  |  |
| `txHash` | `String?` |  | Chain position; unique with eventIndex so replays are no-ops. |
| `eventIndex` | `Int?` |  |  |
| `tippedAt` | `DateTime` |  | When the tip happened on chain. |
| `createdAt` | `DateTime` | `@default(now())` |  |

**Model attributes**

- `@@unique([txHash, eventIndex])`
- `@@index([keyId, tippedAt])`
- `@@map("key_tips")`

### KeyTipTotal

Cumulative tips per key, maintained transactionally with KeyTip rows.

| Field | Type | Attributes | Description |
| --- | --- | --- | --- |
| `id` | `String` | `@id @default(cuid())` |  |
| `keyId` | `String` | `@unique` |  |
| `total` | `Decimal` | `@default(0) @db.Decimal(20, 7)` |  |
| `count` | `Int` | `@default(0)` |  |
| `updatedAt` | `DateTime` | `@updatedAt` |  |

**Model attributes**

- `@@map("key_tip_totals")`

### KeyReserve

Current reserve balance per key (#1140), maintained from ReserveAccrued / ReserveDeployed events.

| Field | Type | Attributes | Description |
| --- | --- | --- | --- |
| `id` | `String` | `@id @default(cuid())` |  |
| `keyId` | `String` | `@unique` |  |
| `balance` | `Decimal` | `@default(0) @db.Decimal(20, 7)` | Current reserve balance in XLM. |
| `totalAccrued` | `Decimal` | `@default(0) @db.Decimal(20, 7)` | Lifetime accrued (XLM). |
| `totalDeployed` | `Decimal` | `@default(0) @db.Decimal(20, 7)` | Lifetime deployed (XLM). |
| `updatedAt` | `DateTime` | `@updatedAt` |  |

**Model attributes**

- `@@map("key_reserves")`

### KeyReserveEvent

Append-only reserve event log; (txHash, eventIndex) uniqueness makes replayed events no-ops so the balance above never double-counts.

| Field | Type | Attributes | Description |
| --- | --- | --- | --- |
| `id` | `String` | `@id @default(cuid())` |  |
| `keyId` | `String` |  |  |
| `type` | `String` |  | "accrued" &#124; "deployed". |
| `amount` | `Decimal` | `@db.Decimal(20, 7)` | Amount in XLM. |
| `ledger` | `Int?` |  |  |
| `txHash` | `String?` |  |  |
| `eventIndex` | `Int?` |  |  |
| `createdAt` | `DateTime` | `@default(now())` |  |

**Model attributes**

- `@@unique([txHash, eventIndex])`
- `@@index([keyId])`
- `@@map("key_reserve_events")`

## key-depth.prisma

[Schema source](../../prisma/schema/key-depth.prisma)

### KeyDepth

| Field | Type | Attributes | Description |
| --- | --- | --- | --- |
| `id` | `String` | `@id @default(cuid())` |  |
| `creatorId` | `String` |  | Key ID (CreatorProfile.id) the level belongs to. |
| `side` | `String` |  | "bid" &#124; "ask". |
| `price` | `BigInt` |  | Level price in stroops. |
| `volume` | `BigInt` |  | Current total open volume at this level (0 = empty). |
| `ledger` | `Int` |  | Position of the last applied event; older events are ignored. |
| `eventIndex` | `Int` |  |  |
| `txHash` | `String` |  |  |
| `updatedAt` | `DateTime` | `@updatedAt` |  |

**Model attributes**

- `@@unique([creatorId, side, price])`
- `@@map("key_depth")`

## key-export.prisma

[Schema source](../../prisma/schema/key-export.prisma)

### KeyExportJob

| Field | Type | Attributes | Description |
| --- | --- | --- | --- |
| `id` | `String` | `@id @default(cuid())` |  |
| `keyId` | `String` |  | Resolved creator profile id the export belongs to. |
| `requestedBy` | `String` |  | Wallet that requested the export (creator-only access is enforced at the route, this records the actor for auditing). |
| `format` | `String` |  | 'csv' &#124; 'json'. |
| `from` | `DateTime?` |  | Inclusive lower bound applied to every data type; null = open-ended. |
| `to` | `DateTime?` |  | Inclusive upper bound applied to every data type; null = open-ended. |
| `status` | `String` | `@default("PENDING")` | PENDING -&gt; PROCESSING -&gt; READY &#124; FAILED. |
| `fileName` | `String?` |  | Suggested download filename, set once the export completes. |
| `contentType` | `String?` |  | MIME type of `content`, set once the export completes. |
| `content` | `String?` |  | Serialised export payload (CSV text or JSON string). |
| `recordCount` | `Int?` |  | Number of data records exported (trades + holder snapshots + revenue events + milestone events); the CSV summary row is not counted. |
| `error` | `String?` |  | Failure reason when status = FAILED. |
| `expiresAt` | `DateTime` |  | When the signed download URL stops being valid. |
| `startedAt` | `DateTime?` |  |  |
| `completedAt` | `DateTime?` |  |  |
| `createdAt` | `DateTime` | `@default(now())` |  |
| `updatedAt` | `DateTime` | `@updatedAt` |  |

**Model attributes**

- `@@index([keyId, createdAt])`
- `@@index([status])`
- `@@map("key_export_jobs")`

## key-fee-history.prisma

[Schema source](../../prisma/schema/key-fee-history.prisma)

### KeyFeeHistory

| Field | Type | Attributes | Description |
| --- | --- | --- | --- |
| `id` | `String` | `@id @default(cuid())` |  |
| `keyId` | `String` | `@map("key_id")` |  |
| `feeBps` | `Int` | `@map("fee_bps")` |  |
| `previousFeeBps` | `Int?` | `@map("previous_fee_bps")` |  |
| `volumeBracket` | `String?` | `@map("volume_bracket")` |  |
| `rolling24hVolume` | `String?` | `@map("rolling_24h_volume")` |  |
| `ledger` | `Int` |  |  |
| `txHash` | `String` | `@map("tx_hash")` |  |
| `eventIndex` | `Int` | `@map("event_index")` |  |
| `timestamp` | `DateTime` |  |  |
| `createdAt` | `DateTime` | `@default(now()) @map("created_at")` |  |

**Model attributes**

- `@@unique([txHash, eventIndex])`
- `@@index([keyId, timestamp(sort: Desc)])`
- `@@index([keyId])`
- `@@map("key_fee_history")`

## key-fee-tier.prisma

[Schema source](../../prisma/schema/key-fee-tier.prisma)

### KeyFeeTier

| Field | Type | Attributes | Description |
| --- | --- | --- | --- |
| `id` | `String` | `@id @default(cuid())` |  |
| `keyId` | `String` |  | Creator key the tier belongs to (the key contract address). |
| `tierIndex` | `Int` |  | Ascending tier position (0 is the entry tier). |
| `volumeThreshold` | `Decimal` | `@db.Decimal(30, 0)` | Rolling 24h volume threshold in stroops (1 XLM = 10^7 stroops). |
| `feeBps` | `Int` |  | Effective fee in basis points once the threshold is reached. |
| `createdAt` | `DateTime` | `@default(now())` |  |
| `updatedAt` | `DateTime` | `@updatedAt` |  |

**Model attributes**

- `@@unique([keyId, tierIndex])`
- `@@index([keyId])`
- `@@map("key_fee_tiers")`

## key-launch-auction.prisma

[Schema source](../../prisma/schema/key-launch-auction.prisma)

### KeyLaunchAuction

On-chain launch auction current state.

| Field | Type | Attributes | Description |
| --- | --- | --- | --- |
| `id` | `String` | `@id @default(cuid())` |  |
| `auctionId` | `String` | `@unique` |  |
| `keyId` | `String` | `@unique` |  |
| `status` | `String` | `@default("active")` |  |
| `reserve` | `Decimal` | `@db.Decimal(36, 7)` |  |
| `highestBid` | `Decimal?` | `@db.Decimal(36, 7)` |  |
| `highestBidder` | `String?` |  |  |
| `clearingPrice` | `Decimal?` | `@db.Decimal(36, 7)` |  |
| `startsAt` | `DateTime` |  |  |
| `endsAt` | `DateTime` |  |  |
| `settledAt` | `DateTime?` |  |  |
| `createdTxHash` | `String` |  |  |
| `createdEventIndex` | `Int` |  |  |
| `settledTxHash` | `String?` |  |  |
| `settledEventIndex` | `Int?` |  |  |
| `ledger` | `Int` |  |  |
| `createdAt` | `DateTime` | `@default(now())` |  |
| `updatedAt` | `DateTime` | `@updatedAt` |  |
| `bids` | [`KeyLaunchAuctionBid[]`](#keylaunchauctionbid) |  |  |

**Model attributes**

- `@@unique([createdTxHash, createdEventIndex])`
- `@@unique([settledTxHash, settledEventIndex])`
- `@@index([keyId, status])`
- `@@map("key_auctions")`

### KeyLaunchAuctionBid

Immutable bid history for a launch auction.

| Field | Type | Attributes | Description |
| --- | --- | --- | --- |
| `id` | `String` | `@id @default(cuid())` |  |
| `auctionId` | `String` |  |  |
| `bidder` | `String` |  |  |
| `amount` | `Decimal` | `@db.Decimal(36, 7)` |  |
| `placedAt` | `DateTime` |  |  |
| `txHash` | `String` |  |  |
| `eventIndex` | `Int` |  |  |
| `ledger` | `Int` |  |  |
| `createdAt` | `DateTime` | `@default(now())` |  |
| `auction` | [`KeyLaunchAuction`](#keylaunchauction) | `@relation(fields: [auctionId], references: [auctionId], onDelete: Cascade)` |  |

**Model attributes**

- `@@unique([txHash, eventIndex])`
- `@@index([auctionId, placedAt(sort: Desc)])`
- `@@map("key_auction_bids")`

## key-leaderboard.prisma

[Schema source](../../prisma/schema/key-leaderboard.prisma)

### KeyLeaderboard

Current per-wallet key leaderboard metrics, indexed from LeaderboardUpdated contract events. The ledger/event index watermark makes replays and out-of-order delivery converge on the latest snapshot.

| Field | Type | Attributes | Description |
| --- | --- | --- | --- |
| `id` | `String` | `@id @default(cuid())` |  |
| `creatorId` | `String` |  | Key ID is not a foreign key so events preceding key registration are retained. |
| `wallet` | `String` |  |  |
| `volume` | `BigInt` |  |  |
| `pnl` | `BigInt` |  |  |
| `holdingDays` | `BigInt` |  |  |
| `ledger` | `Int` |  |  |
| `eventIndex` | `Int` |  |  |
| `txHash` | `String` |  |  |
| `updatedAt` | `DateTime` | `@updatedAt` |  |

**Model attributes**

- `@@unique([creatorId, wallet])`
- `@@index([creatorId, volume(sort: Desc), wallet], map: "key_leaderboards_creatorId_volume_idx")`
- `@@index([creatorId, pnl(sort: Desc), wallet], map: "key_leaderboards_creatorId_pnl_idx")`
- `@@index([creatorId, holdingDays(sort: Desc), wallet], map: "key_leaderboards_creatorId_holdingDays_idx")`
- `@@map("key_leaderboards")`

## key-lp-rewards.prisma

[Schema source](../../prisma/schema/key-lp-rewards.prisma)

### KeyLpPosition

One LP position per (key, wallet).  `eligibleLpTokens` is the balance that earns in the epoch being processed: deposits only become eligible at the first epoch boundary after they land (so a new position joins the *next* epoch's distribution), while withdrawals reduce eligibility immediately.

| Field | Type | Attributes | Description |
| --- | --- | --- | --- |
| `id` | `String` | `@id @default(cuid())` |  |
| `keyId` | `String` |  |  |
| `wallet` | `String` |  |  |
| `lpTokens` | `Decimal` | `@default(0) @db.Decimal(38, 7)` |  |
| `entryPrice` | `Decimal` | `@default(0) @db.Decimal(38, 7)` |  |
| `eligibleLpTokens` | `Decimal` | `@default(0) @db.Decimal(38, 7)` |  |
| `accruedRewards` | `Decimal` | `@default(0) @db.Decimal(38, 0)` |  |
| `claimedRewards` | `Decimal` | `@default(0) @db.Decimal(38, 0)` |  |
| `lastDepositAt` | `DateTime?` |  |  |
| `lastAccruedEpochEnd` | `DateTime?` |  |  |
| `createdAt` | `DateTime` | `@default(now())` |  |
| `updatedAt` | `DateTime` | `@updatedAt` |  |
| `accruals` | [`KeyLpRewardAccrual[]`](#keylprewardaccrual) |  |  |
| `claims` | [`KeyLpRewardClaim[]`](#keylprewardclaim) |  |  |

**Model attributes**

- `@@unique([keyId, wallet])`
- `@@index([wallet])`
- `@@map("key_lp_positions")`

### KeyLpRewardPool

Per-key reward pool. `balance` is funded but not yet distributed (carried over when an epoch has no eligible liquidity). `lastEpochEnd` is the accrual cursor: the next epoch to process starts here.

| Field | Type | Attributes | Description |
| --- | --- | --- | --- |
| `keyId` | `String` | `@id` |  |
| `balance` | `Decimal` | `@default(0) @db.Decimal(38, 0)` |  |
| `totalFunded` | `Decimal` | `@default(0) @db.Decimal(38, 0)` |  |
| `totalDistributed` | `Decimal` | `@default(0) @db.Decimal(38, 0)` |  |
| `lastEpochEnd` | `DateTime` |  |  |
| `createdAt` | `DateTime` | `@default(now())` |  |
| `updatedAt` | `DateTime` | `@updatedAt` |  |

**Model attributes**

- `@@map("key_lp_reward_pools")`

### KeyLpRewardEpoch

Audit row for one processed hourly epoch of one key. The unique (keyId, epochStart) pair makes epoch processing idempotent.

| Field | Type | Attributes | Description |
| --- | --- | --- | --- |
| `id` | `String` | `@id @default(cuid())` |  |
| `keyId` | `String` |  |  |
| `epochStart` | `DateTime` |  |  |
| `epochEnd` | `DateTime` |  |  |
| `tradeVolume` | `Decimal` | `@db.Decimal(38, 0)` |  |
| `lpFeeBps` | `Int` |  |  |
| `fundedAmount` | `Decimal` | `@db.Decimal(38, 0)` |  |
| `poolAmount` | `Decimal` | `@db.Decimal(38, 0)` | Pool balance available for this epoch (carry-over + funded). |
| `distributedAmount` | `Decimal` | `@db.Decimal(38, 0)` |  |
| `carriedOverAmount` | `Decimal` | `@db.Decimal(38, 0)` |  |
| `totalEligibleLpTokens` | `Decimal` | `@db.Decimal(38, 7)` |  |
| `positionCount` | `Int` |  |  |
| `createdAt` | `DateTime` | `@default(now())` |  |
| `accruals` | [`KeyLpRewardAccrual[]`](#keylprewardaccrual) |  |  |

**Model attributes**

- `@@unique([keyId, epochStart])`
- `@@index([epochStart])`
- `@@map("key_lp_reward_epochs")`

### KeyLpRewardAccrual

One position's pro-rata share of one epoch's pool.

| Field | Type | Attributes | Description |
| --- | --- | --- | --- |
| `id` | `String` | `@id @default(cuid())` |  |
| `epochId` | `String` |  |  |
| `positionId` | `String` |  |  |
| `eligibleLpTokens` | `Decimal` | `@db.Decimal(38, 7)` |  |
| `amount` | `Decimal` | `@db.Decimal(38, 0)` |  |
| `createdAt` | `DateTime` | `@default(now())` |  |
| `epoch` | [`KeyLpRewardEpoch`](#keylprewardepoch) | `@relation(fields: [epochId], references: [id], onDelete: Cascade)` |  |
| `position` | [`KeyLpPosition`](#keylpposition) | `@relation(fields: [positionId], references: [id], onDelete: Cascade)` |  |

**Model attributes**

- `@@unique([epochId, positionId])`
- `@@index([positionId])`
- `@@map("key_lp_reward_accruals")`

### KeyLpRewardClaim

A claim of accrued rewards. Created atomically with the position's claimedRewards update; `status` tracks payout settlement to the wallet.

| Field | Type | Attributes | Description |
| --- | --- | --- | --- |
| `id` | `String` | `@id @default(cuid())` |  |
| `positionId` | `String` |  |  |
| `keyId` | `String` |  |  |
| `wallet` | `String` |  |  |
| `amount` | `Decimal` | `@db.Decimal(38, 0)` |  |
| `status` | `String` | `@default("pending")` | pending &#124; settled &#124; failed |
| `txHash` | `String?` |  |  |
| `settledAt` | `DateTime?` |  |  |
| `createdAt` | `DateTime` | `@default(now())` |  |
| `position` | [`KeyLpPosition`](#keylpposition) | `@relation(fields: [positionId], references: [id], onDelete: Cascade)` |  |

**Model attributes**

- `@@index([keyId, wallet, createdAt(sort: Desc)])`
- `@@index([status])`
- `@@map("key_lp_reward_claims")`

## key-metadata.prisma

[Schema source](../../prisma/schema/key-metadata.prisma)

### KeyMetadata

| Field | Type | Attributes | Description |
| --- | --- | --- | --- |
| `id` | `String` | `@id @default(cuid())` |  |
| `keyId` | `String` | `@unique` |  |
| `keyAddress` | `String?` |  |  |
| `name` | `String` |  |  |
| `symbol` | `String` |  |  |
| `description` | `String?` |  |  |
| `imageCid` | `String?` | `@map("image_cid")` |  |
| `imageUrl` | `String?` | `@map("image_url")` |  |
| `lastSyncedAt` | `DateTime` | `@default(now()) @map("last_synced_at")` |  |
| `contractUpdatedAt` | `DateTime?` | `@map("contract_updated_at")` |  |
| `txHash` | `String?` | `@map("tx_hash")` |  |
| `ledger` | `Int?` |  |  |
| `createdAt` | `DateTime` | `@default(now()) @map("created_at")` |  |
| `updatedAt` | `DateTime` | `@updatedAt @map("updated_at")` |  |
| `milestones` | [`KeyMilestone[]`](#keymilestone) |  |  |

**Model attributes**

- `@@index([keyId])`
- `@@index([keyAddress])`
- `@@map("key_metadata")`

### KeyMilestone

| Field | Type | Attributes | Description |
| --- | --- | --- | --- |
| `id` | `String` | `@id @default(cuid())` |  |
| `keyId` | `String` |  |  |
| `keyMetadataId` | `String?` |  |  |
| `milestoneIndex` | `Int` |  |  |
| `supplyAtCrossing` | `BigInt` | `@map("supply_at_crossing")` |  |
| `feeBps` | `Int` | `@map("fee_bps")` |  |
| `timestamp` | `DateTime` |  |  |
| `txHash` | `String` | `@map("tx_hash")` |  |
| `ledger` | `Int` |  |  |
| `createdAt` | `DateTime` | `@default(now()) @map("created_at")` |  |
| `keyMetadata` | [`KeyMetadata?`](#keymetadata) | `@relation(fields: [keyMetadataId], references: [id], onDelete: SetNull)` |  |

**Model attributes**

- `@@unique([keyId, milestoneIndex])`
- `@@unique([keyId, txHash, ledger])`
- `@@index([keyId, supplyAtCrossing])`
- `@@map("key_milestones")`

## key-post-reaction.prisma

[Schema source](../../prisma/schema/key-post-reaction.prisma)

### KeyPostReaction

One emoji reaction from a key holder to a creator post (#1533). Unique per wallet and post; a new reaction replaces the previous emoji.

| Field | Type | Attributes | Description |
| --- | --- | --- | --- |
| `id` | `String` | `@id @default(cuid())` |  |
| `keyId` | `String` | `@map("key_id")` |  |
| `postId` | `String` | `@map("post_id")` |  |
| `wallet` | `String` |  |  |
| `emoji` | `String` |  |  |
| `createdAt` | `DateTime` | `@default(now()) @map("created_at")` |  |
| `updatedAt` | `DateTime` | `@updatedAt @map("updated_at")` |  |

**Model attributes**

- `@@unique([wallet, postId])`
- `@@index([keyId, postId])`
- `@@map("key_post_reactions")`

## key-price-snapshot.prisma

[Schema source](../../prisma/schema/key-price-snapshot.prisma)

### KeyPriceSnapshot

| Field | Type | Attributes | Description |
| --- | --- | --- | --- |
| `id` | `String` | `@id @default(cuid())` |  |
| `keyId` | `String` |  | Key ID (CreatorProfile.id) the snapshot belongs to. |
| `price` | `BigInt` |  | Price in stroops at snapshot time. |
| `supply` | `BigInt` | `@default(0)` | Circulating supply immediately after the trade. |
| `direction` | `String` | `@default("BUY")` | Trade direction that produced this snapshot. |
| `recordedAt` | `DateTime` | `@default(now())` | When the price observation was recorded on chain. |
| `ledger` | `Int?` |  | Ledger sequence the observation came from, when available. |
| `txHash` | `String?` |  | Transaction hash the observation came from, when available. |
| `eventIndex` | `Int?` |  | Event index within the transaction, when available. |
| `indexedAt` | `DateTime` | `@default(now())` |  |

**Model attributes**

- `@@index([keyId, recordedAt])`
- `@@index([ledger])`
- `@@map("key_price_snapshots")`

## key-registration.prisma

[Schema source](../../prisma/schema/key-registration.prisma)

### RegisteredKey

| Field | Type | Attributes | Description |
| --- | --- | --- | --- |
| `id` | `String` | `@id @default(cuid())` |  |
| `keyAddress` | `String` | `@unique` |  |
| `creatorWallet` | `String` |  |  |
| `handle` | `String?` |  |  |
| `displayName` | `String?` |  |  |
| `metadata` | `Json?` |  |  |
| `status` | `String` | `@default("ACTIVE")` |  |
| `createdAt` | `DateTime` | `@default(now())` |  |
| `updatedAt` | `DateTime` | `@updatedAt` |  |

**Model attributes**

- `@@index([keyAddress])`
- `@@index([creatorWallet])`

## key-report.prisma

[Schema source](../../prisma/schema/key-report.prisma)

### KeyReport

| Field | Type | Attributes | Description |
| --- | --- | --- | --- |
| `id` | `String` | `@id @default(cuid())` |  |
| `keyId` | `String` |  |  |
| `reporter` | `String` |  | Stellar wallet address of the reporting wallet. |
| `reason` | `KeyReportReason` |  |  |
| `details` | `String?` | `@db.VarChar(500)` | Optional free-text context, max 500 characters (enforced at the API). |
| `status` | `KeyReportStatus` | `@default(open)` |  |
| `createdAt` | `DateTime` | `@default(now())` |  |
| `updatedAt` | `DateTime` | `@updatedAt` |  |
| `key` | [`CreatorProfile`](#creatorprofile) | `@relation(fields: [keyId], references: [id], onDelete: Cascade)` |  |

**Model attributes**

- `@@index([reporter])`
- `@@index([keyId, reporter, status])`
- `@@index([status, createdAt(sort: Desc), id(sort: Desc)])`
- `@@index([createdAt(sort: Desc), id(sort: Desc)])`
- `@@map("key_reports")`

## key-retirement.prisma

[Schema source](../../prisma/schema/key-retirement.prisma)

### KeyRetirement

Append-only retirement/deprecation lifecycle event log.

| Field | Type | Attributes | Description |
| --- | --- | --- | --- |
| `id` | `String` | `@id @default(cuid())` |  |
| `keyId` | `String` |  |  |
| `eventType` | `String` |  |  |
| `status` | `String` |  |  |
| `buybackPrice` | `Decimal?` | `@db.Decimal(36, 7)` |  |
| `noticeExpiry` | `DateTime?` |  |  |
| `reason` | `String?` |  |  |
| `occurredAt` | `DateTime` |  |  |
| `txHash` | `String` |  |  |
| `eventIndex` | `Int` |  |  |
| `ledger` | `Int` |  |  |
| `createdAt` | `DateTime` | `@default(now())` |  |

**Model attributes**

- `@@unique([txHash, eventIndex])`
- `@@index([keyId, occurredAt(sort: Desc)])`
- `@@map("key_retirement")`

## key-snapshot.prisma

[Schema source](../../prisma/schema/key-snapshot.prisma)

### KeyAnalyticsSnapshot

| Field | Type | Attributes | Description |
| --- | --- | --- | --- |
| `id` | `String` | `@id @default(cuid())` |  |
| `creatorId` | `String` |  | Key ID (CreatorProfile.id) the snapshot belongs to. |
| `snapshotDate` | `DateTime` | `@db.Date` | UTC calendar day the snapshot represents. |
| `price` | `BigInt` |  | Key price in stroops at snapshot time. |
| `volume` | `BigInt` |  | Trading volume for the day in stroops. |
| `holderCount` | `Int` |  | Number of distinct holders at snapshot time. |
| `marketCap` | `BigInt` |  | Market cap in stroops at snapshot time. |
| `takenAt` | `DateTime` |  | Exact time the contract took the snapshot. |
| `ledger` | `Int` |  |  |
| `txHash` | `String` |  |  |
| `eventIndex` | `Int` |  |  |
| `indexedAt` | `DateTime` | `@default(now())` |  |
| `updatedAt` | `DateTime` | `@updatedAt` |  |

**Model attributes**

- `@@unique([creatorId, snapshotDate])`
- `@@index([ledger])`
- `@@map("key_snapshots")`

## kyc.prisma

[Schema source](../../prisma/schema/kyc.prisma)

### KycRecord

| Field | Type | Attributes | Description |
| --- | --- | --- | --- |
| `id` | `String` | `@id @default(cuid())` |  |
| `walletAddress` | `String` | `@unique` |  |
| `status` | `String` | `@default("APPROVED")` |  |
| `approvedAt` | `DateTime?` |  |  |
| `createdAt` | `DateTime` | `@default(now())` |  |
| `updatedAt` | `DateTime` | `@updatedAt` |  |

**Model attributes**

- `@@index([walletAddress])`
- `@@index([status])`

## launch-cap.prisma

[Schema source](../../prisma/schema/launch-cap.prisma)

### LaunchCapConfig

| Field | Type | Attributes | Description |
| --- | --- | --- | --- |
| `keyId` | `String` | `@id` |  |
| `startLedger` | `Int` |  |  |
| `endLedger` | `Int` |  |  |
| `startCap` | `String` |  |  |
| `endCap` | `String` |  |  |
| `exemptWallets` | `String[]` | `@default([])` |  |
| `updatedAt` | `DateTime` | `@updatedAt` |  |

**Model attributes**

- `@@map("launch_cap_configs")`

### LaunchPurchase

| Field | Type | Attributes | Description |
| --- | --- | --- | --- |
| `id` | `String` | `@id` |  |
| `keyId` | `String` |  |  |
| `wallet` | `String` |  |  |
| `amount` | `String` |  |  |
| `ledger` | `Int` |  |  |
| `recordedAt` | `DateTime` | `@default(now())` |  |

**Model attributes**

- `@@index([keyId, wallet])`
- `@@index([keyId, ledger])`
- `@@map("launch_purchases")`

## launch-window.prisma

[Schema source](../../prisma/schema/launch-window.prisma)

### LaunchWindow

Commit-reveal fair launch window for a creator key (#1264).

| Field | Type | Attributes | Description |
| --- | --- | --- | --- |
| `id` | `String` | `@id @default(cuid())` |  |
| `keyId` | `String` | `@unique` |  |
| `phase` | `String` | `@default("commit")` | commit &#124; reveal &#124; settled |
| `commitEndLedger` | `Int` |  |  |
| `revealEndLedger` | `Int` |  |  |
| `clearingPrice` | `Decimal?` | `@db.Decimal(36, 7)` |  |
| `commitCount` | `Int` | `@default(0)` |  |
| `revealCount` | `Int` | `@default(0)` |  |
| `settledTxHash` | `String?` |  |  |
| `settledEventIndex` | `Int?` |  |  |
| `createdAt` | `DateTime` | `@default(now())` |  |
| `updatedAt` | `DateTime` | `@updatedAt` |  |
| `commits` | [`LaunchCommit[]`](#launchcommit) |  |  |

**Model attributes**

- `@@index([phase])`
- `@@map("launch_windows")`

### LaunchCommit

Per-wallet commitment and reveal state for a commit-reveal launch (#1264).

| Field | Type | Attributes | Description |
| --- | --- | --- | --- |
| `id` | `String` | `@id @default(cuid())` |  |
| `launchWindowId` | `String` |  |  |
| `keyId` | `String` |  |  |
| `wallet` | `String` |  |  |
| `commitment` | `String` |  |  |
| `revealed` | `Boolean` | `@default(false)` |  |
| `amount` | `Decimal?` | `@db.Decimal(36, 7)` |  |
| `maxPrice` | `Decimal?` | `@db.Decimal(36, 7)` |  |
| `filledAmount` | `Decimal?` | `@db.Decimal(36, 7)` |  |
| `fillStatus` | `String` | `@default("pending")` | pending &#124; revealed &#124; filled &#124; unfilled |
| `commitTxHash` | `String` |  |  |
| `commitEventIndex` | `Int` |  |  |
| `commitLedger` | `Int` |  |  |
| `revealTxHash` | `String?` |  |  |
| `revealEventIndex` | `Int?` |  |  |
| `revealLedger` | `Int?` |  |  |
| `createdAt` | `DateTime` | `@default(now())` |  |
| `updatedAt` | `DateTime` | `@updatedAt` |  |
| `launchWindow` | [`LaunchWindow`](#launchwindow) | `@relation(fields: [launchWindowId], references: [id], onDelete: Cascade)` |  |

**Model attributes**

- `@@unique([commitTxHash, commitEventIndex])`
- `@@unique([keyId, wallet])`
- `@@index([launchWindowId, revealed])`
- `@@map("launch_commits")`

## ledger.prisma

[Schema source](../../prisma/schema/ledger.prisma)

### IndexedLedger

| Field | Type | Attributes | Description |
| --- | --- | --- | --- |
| `id` | `Int` | `@id @default(1)` |  |
| `ledger` | `Int` |  |  |
| `cursor` | `String` |  |  |
| `updatedAt` | `DateTime` | `@updatedAt` |  |

**Model attributes**

- `@@map("indexed_ledgers")`

### LedgerCheckpoint

| Field | Type | Attributes | Description |
| --- | --- | --- | --- |
| `id` | `Int` | `@id @default(autoincrement())` |  |
| `ledger` | `Int` |  |  |
| `ledgerHash` | `String?` |  | Hash of the ledger at `ledger`, as reported by the network (#724). Stored for every ledger ingested by the reorg-aware pipeline so the next ledger's `previousLedgerHash` can be verified against it. Nullable only for checkpoints written before hash tracking existed. |
| `previousLedgerHash` | `String?` |  | The `previousLedgerHash` the ingested ledger carried, when available. |
| `lastProcessedEventIndex` | `Int` |  |  |
| `batchHash` | `String` |  |  |
| `completedAt` | `DateTime` | `@default(now())` |  |

**Model attributes**

- `@@unique([ledger])`
- `@@index([ledger])`
- `@@map("ledger_checkpoints")`

## lending-vault.prisma

[Schema source](../../prisma/schema/lending-vault.prisma)

### LendingPosition

One open borrow against deposited collateral keys. Interest accrues from `openedAt` at `interestRateBps` (annualised), so debt is derived on read rather than persisted.

| Field | Type | Attributes | Description |
| --- | --- | --- | --- |
| `id` | `String` | `@id @default(cuid())` |  |
| `wallet` | `String` |  |  |
| `collateralKeyId` | `String` |  | CreatorProfile id of the deposited collateral key. |
| `collateralQuantity` | `Decimal` | `@db.Decimal(20, 7)` |  |
| `principalXlm` | `Decimal` | `@db.Decimal(20, 7)` | Borrowed principal in XLM, before interest. |
| `interestRateBps` | `Int` | `@default(0)` | Annualised borrow rate in basis points. |
| `openedAt` | `DateTime` | `@default(now())` |  |
| `liquidatedAt` | `DateTime?` |  | Set once the keeper liquidates the position; null while open. |
| `createdAt` | `DateTime` | `@default(now())` |  |
| `updatedAt` | `DateTime` | `@updatedAt` |  |
| `health` | [`VaultHealth?`](#vaulthealth) |  |  |

**Model attributes**

- `@@index([wallet])`
- `@@index([liquidatedAt])`
- `@@map("lending_positions")`

### VaultHealth

Latest health computed for a lending position by the monitor; one row per position. `warningAt` is stamped the first pass health drops below the warning threshold and cleared on recovery, so a borrower is warned exactly once per drop.

| Field | Type | Attributes | Description |
| --- | --- | --- | --- |
| `id` | `String` | `@id @default(cuid())` |  |
| `positionId` | `String` | `@unique` |  |
| `wallet` | `String` |  |  |
| `healthFactor` | `Decimal` | `@db.Decimal(18, 8)` |  |
| `collateralValueXlm` | `Decimal` | `@db.Decimal(20, 7)` |  |
| `debtXlm` | `Decimal` | `@db.Decimal(20, 7)` |  |
| `liquidationPriceXlm` | `Decimal?` | `@db.Decimal(20, 7)` |  |
| `warningAt` | `DateTime?` |  |  |
| `computedAt` | `DateTime` | `@default(now())` |  |
| `position` | [`LendingPosition`](#lendingposition) | `@relation(fields: [positionId], references: [id], onDelete: Cascade)` |  |

**Model attributes**

- `@@index([wallet])`
- `@@index([healthFactor])`
- `@@map("vault_health")`

## limit-order.prisma

[Schema source](../../prisma/schema/limit-order.prisma)

### LimitOrder

| Field | Type | Attributes | Description |
| --- | --- | --- | --- |
| `id` | `String` | `@id @default(cuid())` |  |
| `wallet` | `String` |  |  |
| `keyId` | `String` |  |  |
| `side` | `String` |  | "BUY" &#124; "SELL" |
| `targetPrice` | `Decimal` | `@db.Decimal(20, 7)` | Target curve price in XLM. |
| `quantity` | `Decimal` | `@db.Decimal(20, 7)` |  |
| `status` | `String` | `@default("OPEN")` | "OPEN" &#124; "EXECUTABLE" &#124; "EXPIRED". Cancelling deletes the row. |
| `expiresAt` | `DateTime?` |  |  |
| `createdAt` | `DateTime` | `@default(now())` |  |
| `updatedAt` | `DateTime` | `@updatedAt` |  |

**Model attributes**

- `@@index([wallet])`
- `@@index([keyId, status])`
- `@@index([status, createdAt])`
- `@@map("limit_orders")`

## liquidity.prisma

[Schema source](../../prisma/schema/liquidity.prisma)

### LpPosition

| Field | Type | Attributes | Description |
| --- | --- | --- | --- |
| `id` | `String` | `@id @default(cuid())` |  |
| `lpId` | `String` | `@unique @default(cuid())` |  |
| `wallet` | `String` |  |  |
| `keyId` | `String` |  |  |
| `sharePercent` | `Decimal` | `@default(0)` |  |
| `amount` | `Decimal` | `@default(0)` |  |
| `accruedRewards` | `Decimal` | `@default(0)` |  |
| `status` | `String` | `@default("active")` | active &#124; removed |
| `createdAt` | `DateTime` | `@default(now())` |  |
| `updatedAt` | `DateTime` | `@updatedAt` |  |

**Model attributes**

- `@@index([wallet])`
- `@@index([keyId])`

### LpEventLog

| Field | Type | Attributes | Description |
| --- | --- | --- | --- |
| `id` | `String` | `@id @default(cuid())` |  |
| `txHash` | `String` |  |  |
| `eventIndex` | `Int` |  |  |
| `eventType` | `String` |  |  |
| `createdAt` | `DateTime` | `@default(now())` |  |

**Model attributes**

- `@@unique([txHash, eventIndex])`

### LpRewardAccrual

One row per reward accrual run for a key; the APR is computed over a recent window of these rows (#1482).

| Field | Type | Attributes | Description |
| --- | --- | --- | --- |
| `id` | `String` | `@id @default(cuid())` |  |
| `keyId` | `String` |  |  |
| `amount` | `Decimal` |  |  |
| `recordedAt` | `DateTime` | `@default(now())` |  |

**Model attributes**

- `@@index([keyId, recordedAt])`
- `@@map("lp_reward_accruals")`

## lp-allocation.prisma

[Schema source](../../prisma/schema/lp-allocation.prisma)

### LpAllocation

One LPAllocationSent contract event. Append-only: the protocol only ever sends LP into the pool from buys in the current scope (no corresponding "LP removed" event exists yet), so cumulative amount contributed and current LP balance are the same figure for now.

| Field | Type | Attributes | Description |
| --- | --- | --- | --- |
| `id` | `String` | `@id @default(cuid())` |  |
| `creatorId` | `String` |  |  |
| `amountXlm` | `Decimal` | `@db.Decimal(20, 7)` |  |
| `ledger` | `Int` |  |  |
| `txHash` | `String` |  |  |
| `eventIndex` | `Int` |  |  |
| `allocatedAt` | `DateTime` |  |  |
| `createdAt` | `DateTime` | `@default(now())` |  |

**Model attributes**

- `@@unique([txHash, eventIndex])`
- `@@index([creatorId])`
- `@@index([allocatedAt(sort: Desc)])`
- `@@index([ledger])`

## marketplace.prisma

[Schema source](../../prisma/schema/marketplace.prisma)

### ApprovedMarketplace

| Field | Type | Attributes | Description |
| --- | --- | --- | --- |
| `address` | `String` | `@id` |  |
| `approved` | `Boolean` | `@default(false)` |  |
| `approvedAt` | `DateTime?` |  |  |
| `ledger` | `Int` | `@default(-1)` |  |
| `transactionIndex` | `Int?` |  |  |
| `eventIndex` | `Int` | `@default(-1)` |  |
| `txHash` | `String` | `@default("")` |  |

**Model attributes**

- `@@index([approved, approvedAt])`
- `@@map("approved_marketplaces")`

### KeyRoyaltyEnforcement

| Field | Type | Attributes | Description |
| --- | --- | --- | --- |
| `keyId` | `String` | `@id` |  |
| `royaltyEnforced` | `Boolean` | `@default(false)` |  |
| `locked` | `Boolean` | `@default(false)` |  |
| `ledger` | `Int` | `@default(-1)` |  |
| `transactionIndex` | `Int?` |  |  |
| `eventIndex` | `Int` | `@default(-1)` |  |
| `txHash` | `String` | `@default("")` |  |

**Model attributes**

- `@@map("key_royalty_enforcement")`

### MarketplaceRegistryEvent

Event receipts make chain replays no-ops across indexer restarts.

| Field | Type | Attributes | Description |
| --- | --- | --- | --- |
| `id` | `String` | `@id @default(cuid())` |  |
| `eventType` | `String` |  |  |
| `ledger` | `Int` |  |  |
| `transactionIndex` | `Int?` |  |  |
| `txHash` | `String` |  |  |
| `eventIndex` | `Int` |  |  |

**Model attributes**

- `@@unique([txHash, eventIndex])`
- `@@map("marketplace_registry_events")`

## merkle.prisma

[Schema source](../../prisma/schema/merkle.prisma)

### Event

| Field | Type | Attributes | Description |
| --- | --- | --- | --- |
| `id` | `String` | `@id @default(cuid())` |  |
| `network` | `String` |  |  |
| `contractId` | `String` |  |  |
| `ledger` | `Int` |  |  |
| `txHash` | `String` |  |  |
| `eventIndex` | `Int` |  |  |
| `topic` | `String` |  |  |
| `dataJson` | `String` |  |  |
| `leafHash` | `String` |  |  |
| `leafIndex` | `Int` |  |  |
| `partitionId` | `String` |  |  |
| `createdAt` | `DateTime` | `@default(now())` |  |

**Model attributes**

- `@@unique([txHash, eventIndex])`
- `@@unique([partitionId, leafIndex])`
- `@@index([partitionId])`
- `@@index([network, contractId])`
- `@@index([ledger])`
- `@@index([topic])`

### MerkleTreeState

| Field | Type | Attributes | Description |
| --- | --- | --- | --- |
| `id` | `String` | `@id @default(cuid())` |  |
| `partitionId` | `String` |  |  |
| `level` | `Int` |  |  |
| `position` | `Int` |  |  |
| `hash` | `String` |  |  |
| `createdAt` | `DateTime` | `@default(now())` |  |
| `updatedAt` | `DateTime` | `@updatedAt` |  |

**Model attributes**

- `@@unique([partitionId, level, position])`
- `@@index([partitionId, level])`

### MerklePartitionRoot

| Field | Type | Attributes | Description |
| --- | --- | --- | --- |
| `id` | `String` | `@id @default(cuid())` |  |
| `partitionId` | `String` | `@unique` |  |
| `network` | `String` |  |  |
| `contractId` | `String` |  |  |
| `ledgerStart` | `Int` |  |  |
| `ledgerEnd` | `Int` |  |  |
| `root` | `String` |  |  |
| `eventCount` | `Int` |  |  |
| `sorobanTxHash` | `String?` |  |  |
| `status` | `PartitionStatus` | `@default(OPEN)` |  |
| `retryCount` | `Int` | `@default(0)` |  |
| `lastError` | `String?` |  |  |
| `closedAt` | `DateTime?` |  |  |
| `publishedAt` | `DateTime?` |  |  |
| `createdAt` | `DateTime` | `@default(now())` |  |
| `updatedAt` | `DateTime` | `@updatedAt` |  |

**Model attributes**

- `@@index([network, contractId])`
- `@@index([status])`

## milestone-claim.prisma

[Schema source](../../prisma/schema/milestone-claim.prisma)

### MilestoneClaim

Holder tenure milestone reward claimed on-chain.

| Field | Type | Attributes | Description |
| --- | --- | --- | --- |
| `id` | `String` | `@id @default(cuid())` |  |
| `keyId` | `String` |  |  |
| `wallet` | `String` |  |  |
| `milestoneDays` | `Int` |  |  |
| `rewardAmount` | `Decimal?` | `@db.Decimal(36, 7)` |  |
| `claimedAt` | `DateTime` |  |  |
| `txHash` | `String` |  |  |
| `eventIndex` | `Int` |  |  |
| `ledger` | `Int` |  |  |
| `createdAt` | `DateTime` | `@default(now())` |  |

**Model attributes**

- `@@unique([txHash, eventIndex])`
- `@@unique([keyId, wallet, milestoneDays])`
- `@@index([wallet, keyId])`
- `@@map("milestone_claims")`

## multisig.prisma

[Schema source](../../prisma/schema/multisig.prisma)

### MultisigProposal

| Field | Type | Attributes | Description |
| --- | --- | --- | --- |
| `id` | `String` | `@id @default(cuid())` |  |
| `proposalId` | `String` | `@unique` |  |
| `changeType` | `String` |  |  |
| `payload` | `Json` |  |  |
| `status` | `String` | `@default("pending")` | pending until the threshold is met, then pending_execution while the change awaits submission on-chain. `executed` is only set once the transaction hash is known. pending &#124; pending_execution &#124; executed &#124; rejected |
| `txHash` | `String?` |  |  |
| `threshold` | `Int` | `@default(2)` |  |
| `totalSigners` | `Int` | `@default(3)` |  |
| `proposedBy` | `String` |  |  |
| `proposedAt` | `DateTime` | `@default(now())` |  |
| `executedAt` | `DateTime?` |  |  |
| `rejectedAt` | `DateTime?` |  |  |
| `rejectedBy` | `String?` |  |  |
| `rejectionReason` | `String?` |  |  |
| `createdAt` | `DateTime` | `@default(now())` |  |
| `updatedAt` | `DateTime` | `@updatedAt` |  |
| `signatures` | [`MultisigSignature[]`](#multisigsignature) |  |  |

**Model attributes**

- `@@index([status])`
- `@@index([proposedBy])`
- `@@map("multisig_proposals")`

### MultisigSignature

| Field | Type | Attributes | Description |
| --- | --- | --- | --- |
| `id` | `String` | `@id @default(cuid())` |  |
| `proposalId` | `String` |  |  |
| `signer` | `String` |  |  |
| `signedAt` | `DateTime` | `@default(now())` |  |
| `proposal` | [`MultisigProposal`](#multisigproposal) | `@relation(fields: [proposalId], references: [proposalId], onDelete: Cascade)` |  |

**Model attributes**

- `@@unique([proposalId, signer])`
- `@@index([signer])`
- `@@map("multisig_signatures")`

### MultisigAction

| Field | Type | Attributes | Description |
| --- | --- | --- | --- |
| `id` | `String` | `@id @default(cuid())` |  |
| `actionId` | `String` | `@unique` |  |
| `changeType` | `String?` |  |  |
| `payload` | `Json?` |  |  |
| `status` | `String` | `@default("pending")` | pending &#124; executed &#124; expired &#124; rejected |
| `threshold` | `Int` | `@default(2)` |  |
| `totalSigners` | `Int` | `@default(3)` |  |
| `proposedBy` | `String` |  |  |
| `proposedAt` | `DateTime` | `@default(now())` |  |
| `executedAt` | `DateTime?` |  |  |
| `expiredAt` | `DateTime?` |  |  |
| `ledger` | `Int?` |  |  |
| `txHash` | `String?` |  |  |
| `createdAt` | `DateTime` | `@default(now())` |  |
| `updatedAt` | `DateTime` | `@updatedAt` |  |
| `signatures` | [`Signature[]`](#signature) |  |  |

**Model attributes**

- `@@index([status])`
- `@@index([proposedBy])`
- `@@map("multisig_actions")`

### Signature

| Field | Type | Attributes | Description |
| --- | --- | --- | --- |
| `id` | `String` | `@id @default(cuid())` |  |
| `actionId` | `String` |  |  |
| `signer` | `String` |  |  |
| `signedAt` | `DateTime` | `@default(now())` |  |
| `ledger` | `Int?` |  |  |
| `txHash` | `String?` |  |  |
| `action` | [`MultisigAction`](#multisigaction) | `@relation(fields: [actionId], references: [actionId], onDelete: Cascade)` |  |

**Model attributes**

- `@@unique([actionId, signer])`
- `@@index([signer])`
- `@@index([actionId])`
- `@@map("signatures")`

## oracle.prisma

[Schema source](../../prisma/schema/oracle.prisma)

### OracleCaller

External contract addresses approved to call the oracle (#873).  This table mirrors the on-chain approved-caller set. Approvals and revocations are recorded as `pending` until the contract call is submitted and confirmed, at which point `txHash` is filled in. A row must never imply the chain applied a change that was not submitted.

| Field | Type | Attributes | Description |
| --- | --- | --- | --- |
| `id` | `String` | `@id @default(cuid())` |  |
| `address` | `String` | `@unique` |  |
| `addedBy` | `String?` |  |  |
| `status` | `String` | `@default("pending")` | pending &#124; confirmed &#124; removing |
| `txHash` | `String?` |  |  |
| `createdAt` | `DateTime` | `@default(now())` |  |

### OraclePrice

Indexed OraclePriceUpdated contract events. The indexer upserts one row per creator whenever an OraclePriceUpdated event is observed on-chain. The API reads this table to serve the GET /keys/:id/oracle-price endpoint without needing a Soroban RPC round-trip. One row per creator — updated in place (upsert by creatorId).

| Field | Type | Attributes | Description |
| --- | --- | --- | --- |
| `id` | `String` | `@id @default(cuid())` |  |
| `creatorId` | `String` | `@unique` |  |
| `price` | `BigInt` |  |  |
| `ledger` | `Int` |  |  |
| `txHash` | `String` |  |  |
| `updatedAt` | `DateTime` | `@updatedAt` |  |
| `eventAt` | `DateTime` |  |  |

**Model attributes**

- `@@index([creatorId])`
- `@@index([eventAt])`
- `@@map("oracle_prices")`

## ownership.prisma

[Schema source](../../prisma/schema/ownership.prisma)

### KeyOwnership

| Field | Type | Attributes | Description |
| --- | --- | --- | --- |
| `id` | `String` | `@id @default(cuid())` |  |
| `ownerAddress` | `String` |  | The wallet address of the owner |
| `creatorId` | `String` |  | The ID or handle of the creator whose keys are owned |
| `balance` | `Decimal` | `@default(0)` | The amount of keys owned |
| `costBasis` | `Decimal?` | `@default(0)` |  |
| `realisedPnl` | `Decimal?` | `@default(0)` | Lifetime realised P&amp;L in XLM, persisted at sell execution time (#897). |
| `lastBuyAt` | `DateTime?` |  | Timestamp of the owner's most recent buy of this key, if any. |
| `lockupExpiresAt` | `DateTime?` |  | When the current lockup window ends for this holding, if any. |
| `frozen` | `Boolean` | `@default(false)` | Self-custody freeze flag: frozen positions cannot trade or transfer (#885). |
| `frozenAt` | `DateTime?` |  | When the holder froze this position, if currently frozen (#885). |
| `createdAt` | `DateTime` | `@default(now())` |  |
| `updatedAt` | `DateTime` | `@updatedAt` |  |

**Model attributes**

- `@@unique([ownerAddress, creatorId])`
- `@@index([ownerAddress])`
- `@@index([creatorId])`

### KeyBuyback

Payment record for a holder buyback on a deprecated key (#882). Written in the same transaction that zeroes the holder balance so the balance reduction and the payment are atomic.

| Field | Type | Attributes | Description |
| --- | --- | --- | --- |
| `id` | `String` | `@id @default(cuid())` |  |
| `keyId` | `String` |  |  |
| `holderAddress` | `String` |  |  |
| `quantity` | `Decimal` |  |  |
| `pricePerKeyXlm` | `Decimal` | `@db.Decimal(20, 7)` |  |
| `amountXlm` | `Decimal` | `@db.Decimal(20, 7)` |  |
| `status` | `String` | `@default("pending")` | pending until the XLM payout transaction is submitted and confirmed. pending &#124; confirmed |
| `txHash` | `String?` |  |  |
| `processedAt` | `DateTime` | `@default(now())` |  |
| `createdAt` | `DateTime` | `@default(now())` |  |

**Model attributes**

- `@@index([keyId])`
- `@@index([holderAddress])`
- `@@index([processedAt(sort: Desc)])`

## pass-event.prisma

[Schema source](../../prisma/schema/pass-event.prisma)

### PassEvent

Creator event pass indexed from `event_created`, `redeemed`, and `event_closed` (#1332).

| Field | Type | Attributes | Description |
| --- | --- | --- | --- |
| `id` | `String` | `@id` |  |
| `keyId` | `String` |  |  |
| `creatorWallet` | `String` |  |  |
| `title` | `String?` |  |  |
| `startLedger` | `Int` |  |  |
| `endLedger` | `Int` |  |  |
| `capacity` | `Int` |  |  |
| `redeemedCount` | `Int` | `@default(0)` |  |
| `minBalance` | `Decimal` | `@default(1) @db.Decimal(36, 7)` |  |
| `closed` | `Boolean` | `@default(false)` |  |
| `createdTxHash` | `String` |  |  |
| `createdEventIndex` | `Int` |  |  |
| `closedTxHash` | `String?` |  |  |
| `closedEventIndex` | `Int?` |  |  |
| `createdAt` | `DateTime` | `@default(now())` |  |
| `updatedAt` | `DateTime` | `@updatedAt` |  |
| `redemptions` | [`PassRedemption[]`](#passredemption) |  |  |

**Model attributes**

- `@@unique([createdTxHash, createdEventIndex])`
- `@@index([keyId, startLedger])`
- `@@map("pass_events")`

### PassRedemption

Individual holder redemption for a PassEvent (#1332).

| Field | Type | Attributes | Description |
| --- | --- | --- | --- |
| `id` | `String` | `@id @default(cuid())` |  |
| `eventId` | `String` |  |  |
| `wallet` | `String` |  |  |
| `txHash` | `String` |  |  |
| `eventIndex` | `Int` |  |  |
| `ledger` | `Int` |  |  |
| `redeemedAt` | `DateTime` | `@default(now())` |  |
| `event` | [`PassEvent`](#passevent) | `@relation(fields: [eventId], references: [id], onDelete: Cascade)` |  |

**Model attributes**

- `@@unique([txHash, eventIndex])`
- `@@unique([eventId, wallet])`
- `@@index([eventId, ledger(sort: Desc), id(sort: Desc)])`
- `@@map("pass_redemptions")`

## passkey-wallet.prisma

[Schema source](../../prisma/schema/passkey-wallet.prisma)

### PasskeyCredential

| Field | Type | Attributes | Description |
| --- | --- | --- | --- |
| `id` | `String` | `@id @default(cuid())` |  |
| `userId` | `String` |  |  |
| `credentialId` | `String` | `@unique` |  |
| `publicKey` | `String` |  |  |
| `counter` | `Int` | `@default(0)` |  |
| `transports` | `String[]` | `@default([])` |  |
| `deviceType` | `String?` |  |  |
| `backedUp` | `Boolean` | `@default(false)` |  |
| `lastAssertedAt` | `DateTime?` |  |  |
| `createdAt` | `DateTime` | `@default(now())` |  |
| `updatedAt` | `DateTime` | `@updatedAt` |  |

**Model attributes**

- `@@index([userId])`
- `@@map("passkey_credentials")`

### EmbeddedWallet

| Field | Type | Attributes | Description |
| --- | --- | --- | --- |
| `id` | `String` | `@id @default(cuid())` |  |
| `userId` | `String` | `@unique` |  |
| `publicKey` | `String` | `@unique` |  |
| `encryptedSecret` | `String` |  |  |
| `keyVersion` | `String` | `@default("v1")` |  |
| `createdAt` | `DateTime` | `@default(now())` |  |
| `updatedAt` | `DateTime` | `@updatedAt` |  |

**Model attributes**

- `@@index([publicKey])`
- `@@map("embedded_wallets")`

## payment-asset.prisma

[Schema source](../../prisma/schema/payment-asset.prisma)

### PaymentAsset

| Field | Type | Attributes | Description |
| --- | --- | --- | --- |
| `id` | `String` | `@id @default(cuid())` |  |
| `token` | `String` | `@unique` | Stellar asset contract address or "native" for XLM. |
| `symbol` | `String` |  |  |
| `decimals` | `Int` | `@default(7)` |  |
| `oracle` | `String?` |  | Oracle contract address or price feed identifier. |
| `enabled` | `Boolean` | `@default(true)` |  |
| `rate7` | `BigInt?` |  | Last known rate in 7-decimal internal precision (10_000_000 = 1.0 XLM). |
| `rateUpdatedAt` | `DateTime?` |  |  |
| `createdAt` | `DateTime` | `@default(now())` |  |
| `updatedAt` | `DateTime` | `@updatedAt` |  |

**Model attributes**

- `@@index([enabled])`
- `@@index([symbol])`
- `@@map("payment_assets")`

## pol.prisma

[Schema source](../../prisma/schema/pol.prisma)

### PolReserve

Protocol liquidity amounts in native contract integer units (stroops).

| Field | Type | Attributes | Description |
| --- | --- | --- | --- |
| `id` | `String` | `@id` |  |
| `balance` | `Decimal` | `@default(0) @db.Decimal(39, 0)` |  |
| `deployedAmount` | `Decimal` | `@default(0) @db.Decimal(39, 0)` |  |
| `repaidAmount` | `Decimal` | `@default(0) @db.Decimal(39, 0)` |  |
| `updatedAt` | `DateTime` | `@updatedAt` |  |

**Model attributes**

- `@@map("pol_reserves")`

### Backstop

Append-only funding/backstop/repayment receipts. Insert and aggregate delta share a transaction; chain position uniqueness makes replays no-ops.

| Field | Type | Attributes | Description |
| --- | --- | --- | --- |
| `id` | `String` | `@id @default(cuid())` |  |
| `keyId` | `String?` |  |  |
| `type` | `String` |  |  |
| `amount` | `Decimal` | `@db.Decimal(39, 0)` |  |
| `ledger` | `Int` |  |  |
| `eventIndex` | `Int` |  |  |
| `txHash` | `String` |  |  |
| `timestamp` | `DateTime` |  |  |
| `createdAt` | `DateTime` | `@default(now())` |  |

**Model attributes**

- `@@unique([txHash, eventIndex])`
- `@@index([keyId, ledger, eventIndex])`
- `@@map("pol_backstops")`

## price-ceiling.prisma

[Schema source](../../prisma/schema/price-ceiling.prisma)

### PriceCeiling

| Field | Type | Attributes | Description |
| --- | --- | --- | --- |
| `id` | `String` | `@id @default(cuid())` |  |
| `keyId` | `String` | `@unique` |  |
| `ceiling` | `Decimal` | `@db.Decimal(36, 7)` |  |
| `cooloffLedgers` | `Int` | `@default(0)` |  |
| `cooloffEndsAt` | `Int?` |  |  |
| `updatedAt` | `DateTime` | `@updatedAt` |  |
| `createdAt` | `DateTime` | `@default(now())` |  |

**Model attributes**

- `@@index([keyId])`
- `@@map("price_ceilings")`

## price-history.prisma

[Schema source](../../prisma/schema/price-history.prisma)

### CreatorPriceHistory

| Field | Type | Attributes | Description |
| --- | --- | --- | --- |
| `id` | `String` | `@id @default(cuid())` |  |
| `creatorId` | `String` |  | Key ID — the CreatorProfile this snapshot belongs to. |
| `price` | `BigInt` |  | Bonding curve price at the moment of the trade, in stroops. |
| `supply` | `BigInt` | `@default(0)` | Circulating supply immediately after the trade that produced this price. |
| `direction` | `PriceSnapshotDirection` | `@default(BUY)` | Whether the trade that produced this snapshot was a buy or a sell. |
| `recordedAt` | `DateTime` | `@default(now())` |  |
| `creator` | [`CreatorProfile`](#creatorprofile) | `@relation(fields: [creatorId], references: [id], onDelete: Cascade)` |  |

**Model attributes**

- `@@index([creatorId, recordedAt])`
- `@@map("creator_price_history")`

## price-snapshot.prisma

[Schema source](../../prisma/schema/price-snapshot.prisma)

### CreatorPriceSnapshot

Lightweight price read model for creator keys. The indexer upserts this record on every BUY or SELL event so the API can return current_price and price_change_24h with a single DB read instead of a Soroban RPC round-trip. One row per creator — updated in place (upsert by creatorId).

| Field | Type | Attributes | Description |
| --- | --- | --- | --- |
| `id` | `String` | `@id @default(cuid())` |  |
| `creatorId` | `String` | `@unique` |  |
| `currentPrice` | `BigInt` | `@default(0)` |  |
| `price24hAgo` | `BigInt` | `@default(0)` |  |
| `lastTradeAt` | `DateTime?` |  |  |
| `updatedAt` | `DateTime` | `@updatedAt` |  |
| `creator` | [`CreatorProfile`](#creatorprofile) | `@relation(fields: [creatorId], references: [id], onDelete: Cascade)` |  |

**Model attributes**

- `@@index([creatorId])`
- `@@map("creator_price_snapshots")`

## price-velocity-breaker.prisma

[Schema source](../../prisma/schema/price-velocity-breaker.prisma)

### PriceVelocityBreakerTrip

One price velocity breaker trip for a key.

| Field | Type | Attributes | Description |
| --- | --- | --- | --- |
| `id` | `String` | `@id @default(cuid())` |  |
| `keyId` | `String` |  | Creator profile id of the paused key. |
| `velocityPct` | `Decimal` | `@db.Decimal(20, 6)` | Signed percentage move that tripped the breaker (e.g. -62.5). |
| `thresholdPct` | `Decimal` | `@db.Decimal(20, 6)` | Threshold in force at trip time, in percent. |
| `windowSize` | `Int` |  | Number of trades the velocity was measured across. |
| `currentPrice` | `String` |  | Price of the trade that tripped the breaker. |
| `referencePrice` | `String` |  | Price `windowSize` trades earlier. |
| `tradeTxHash` | `String` |  | Trade that tripped the breaker. |
| `tradeLedger` | `Int` |  |  |
| `status` | `String` | `@default("tripped")` | tripped &#124; reset |
| `triggeredAt` | `DateTime` | `@default(now())` |  |
| `resetByWallet` | `String?` |  | Admin wallet whose signature reset the breaker. |
| `resetAt` | `DateTime?` |  |  |

**Model attributes**

- `@@index([keyId, status])`
- `@@index([triggeredAt])`
- `@@map("price_velocity_breaker_trips")`

## protocol-config.prisma

[Schema source](../../prisma/schema/protocol-config.prisma)

### ProtocolConfig

| Field | Type | Attributes | Description |
| --- | --- | --- | --- |
| `id` | `String` | `@id @default("default")` |  |
| `protocolFeeBps` | `Int` | `@default(500)` |  |
| `feeTiers` | `Json` | `@default("[{\"volumeThreshold\": 0, \"feeBps\": 500}, {\"volumeThreshold\": 1000000000000, \"feeBps\": 400}, {\"volumeThreshold\": 5000000000000, \"feeBps\": 300}]")` | Fee tier configuration: JSON array of tier thresholds and fee percentages |
| `pausedAt` | `DateTime?` |  | Timestamp when global trading was paused, if currently paused. |
| `updatedAt` | `DateTime` | `@updatedAt` |  |
| `createdAt` | `DateTime` | `@default(now())` |  |

**Model attributes**

- `@@map("protocol_config")`

## protocol-escape.prisma

[Schema source](../../prisma/schema/protocol-escape.prisma)

### ProtocolPauseEvent

| Field | Type | Attributes | Description |
| --- | --- | --- | --- |
| `id` | `String` | `@id @default(cuid())` |  |
| `kind` | `String` |  | "paused" or "unpaused". |
| `ledger` | `Int` |  |  |
| `eventIndex` | `Int` |  |  |
| `txHash` | `String` |  |  |
| `occurredAt` | `DateTime` |  | Time reported by the contract, or the indexing time when none is given. |
| `indexedAt` | `DateTime` | `@default(now())` |  |

**Model attributes**

- `@@unique([txHash, eventIndex])`
- `@@index([ledger(sort: Desc), eventIndex(sort: Desc)])`
- `@@map("protocol_pause_events")`

### EscapeRedemption

| Field | Type | Attributes | Description |
| --- | --- | --- | --- |
| `id` | `String` | `@id @default(cuid())` |  |
| `keyId` | `String` |  | Key (CreatorProfile.id). Not a foreign key, so an event can arrive before key registration. |
| `wallet` | `String` |  |  |
| `amount` | `Decimal` | `@db.Decimal(38, 7)` | Key amount redeemed through the escape hatch. |
| `ledger` | `Int` |  |  |
| `eventIndex` | `Int` |  |  |
| `txHash` | `String` |  |  |
| `redeemedAt` | `DateTime` |  |  |
| `indexedAt` | `DateTime` | `@default(now())` |  |

**Model attributes**

- `@@unique([txHash, eventIndex])`
- `@@index([keyId, wallet])`
- `@@map("escape_redemptions")`

## protocol-fee-history.prisma

[Schema source](../../prisma/schema/protocol-fee-history.prisma)

### FeeConfigHistory

| Field | Type | Attributes | Description |
| --- | --- | --- | --- |
| `id` | `String` | `@id @default(cuid())` |  |
| `protocolFeeBps` | `Int` |  |  |
| `creatorFeeBps` | `Int?` |  |  |
| `feeTiers` | `Json?` |  |  |
| `effectiveLedger` | `Int` |  |  |
| `txHash` | `String` |  |  |
| `eventIndex` | `Int` |  |  |
| `effectiveAt` | `DateTime` | `@default(now())` |  |
| `createdAt` | `DateTime` | `@default(now())` |  |

**Model attributes**

- `@@unique([txHash, eventIndex])`
- `@@index([effectiveLedger(sort: Desc)])`
- `@@map("fee_config_history")`

### PendingFeeChange

| Field | Type | Attributes | Description |
| --- | --- | --- | --- |
| `id` | `String` | `@id @default(cuid())` |  |
| `changeId` | `String?` | `@unique` |  |
| `protocolFeeBps` | `Int` |  |  |
| `creatorFeeBps` | `Int?` |  |  |
| `feeTiers` | `Json?` |  |  |
| `queuedLedger` | `Int` |  |  |
| `executeAfterLedger` | `Int` |  |  |
| `estimatedExecuteAt` | `DateTime?` |  |  |
| `status` | `PendingFeeChangeStatus` | `@default(PENDING)` |  |
| `queuedTxHash` | `String` |  |  |
| `queuedEventIndex` | `Int` |  |  |
| `resolvedTxHash` | `String?` |  |  |
| `resolvedEventIndex` | `Int?` |  |  |
| `resolvedLedger` | `Int?` |  |  |
| `resolvedAt` | `DateTime?` |  |  |
| `createdAt` | `DateTime` | `@default(now())` |  |
| `updatedAt` | `DateTime` | `@updatedAt` |  |

**Model attributes**

- `@@unique([queuedTxHash, queuedEventIndex])`
- `@@unique([resolvedTxHash, resolvedEventIndex])`
- `@@index([status, queuedLedger(sort: Desc)])`
- `@@map("pending_fee_changes")`

## push-subscription.prisma

[Schema source](../../prisma/schema/push-subscription.prisma)

### PushSubscription

Browser Web Push subscription with per-event preferences (#1314).

| Field | Type | Attributes | Description |
| --- | --- | --- | --- |
| `id` | `String` | `@id @default(cuid())` |  |
| `wallet` | `String` |  |  |
| `endpoint` | `String` | `@unique` |  |
| `keys` | `Json` |  |  |
| `events` | `String[]` |  |  |
| `failureCount` | `Int` | `@default(0)` |  |
| `nextRetryAt` | `DateTime?` |  |  |
| `createdAt` | `DateTime` | `@default(now())` |  |
| `lastSuccessAt` | `DateTime?` |  |  |

**Model attributes**

- `@@index([wallet])`
- `@@map("push_subscriptions")`

## qa.prisma

[Schema source](../../prisma/schema/qa.prisma)

### QaSession

| Field | Type | Attributes | Description |
| --- | --- | --- | --- |
| `id` | `String` | `@id @default(cuid())` |  |
| `keyId` | `String` |  |  |
| `creatorWallet` | `String` |  |  |
| `title` | `String` |  |  |
| `description` | `String?` |  |  |
| `startsAt` | `DateTime` |  |  |
| `durationMinutes` | `Int` |  |  |
| `minBalance` | `Decimal` | `@default(1) @db.Decimal(36, 7)` |  |
| `createdAt` | `DateTime` | `@default(now())` |  |
| `updatedAt` | `DateTime` | `@updatedAt` |  |
| `questions` | [`QaQuestion[]`](#qaquestion) |  |  |

**Model attributes**

- `@@index([keyId, startsAt])`
- `@@map("qa_sessions")`

### QaQuestion

| Field | Type | Attributes | Description |
| --- | --- | --- | --- |
| `id` | `String` | `@id @default(cuid())` |  |
| `sessionId` | `String` |  |  |
| `authorWallet` | `String` |  |  |
| `body` | `String` |  |  |
| `voteCount` | `Int` | `@default(0)` |  |
| `answered` | `Boolean` | `@default(false)` |  |
| `answer` | `String?` |  |  |
| `answeredAt` | `DateTime?` |  |  |
| `answeredBy` | `String?` |  |  |
| `createdAt` | `DateTime` | `@default(now())` |  |
| `updatedAt` | `DateTime` | `@updatedAt` |  |
| `session` | [`QaSession`](#qasession) | `@relation(fields: [sessionId], references: [id], onDelete: Cascade)` |  |
| `votes` | [`QaVote[]`](#qavote) |  |  |

**Model attributes**

- `@@index([sessionId, voteCount(sort: Desc)])`
- `@@index([sessionId, authorWallet, answered])`
- `@@map("qa_questions")`

### QaVote

| Field | Type | Attributes | Description |
| --- | --- | --- | --- |
| `id` | `String` | `@id @default(cuid())` |  |
| `questionId` | `String` |  |  |
| `walletAddress` | `String` |  |  |
| `createdAt` | `DateTime` | `@default(now())` |  |
| `question` | [`QaQuestion`](#qaquestion) | `@relation(fields: [questionId], references: [id], onDelete: Cascade)` |  |

**Model attributes**

- `@@unique([questionId, walletAddress])`
- `@@index([questionId])`
- `@@map("qa_votes")`

## referral.prisma

[Schema source](../../prisma/schema/referral.prisma)

### ReferralCode

Referral code issued once per wallet (#910). Referrers share this code so new wallets can register as their referees via `POST /referrals/register`. The code is generated on demand and is stable for the lifetime of the wallet.

| Field | Type | Attributes | Description |
| --- | --- | --- | --- |
| `id` | `String` | `@id @default(cuid())` |  |
| `walletAddress` | `String` | `@unique` | Wallet the code belongs to |
| `code` | `String` | `@unique` | Public code shared by the referrer |
| `createdAt` | `DateTime` | `@default(now())` |  |

**Model attributes**

- `@@index([walletAddress])`

### Referral

Links a referee wallet to the referrer that owns its referral code (#910). A wallet can only ever be referred once (`refereeAddress` is unique), so a second registration attempt is a 409 conflict.

| Field | Type | Attributes | Description |
| --- | --- | --- | --- |
| `id` | `String` | `@id @default(cuid())` |  |
| `referrerAddress` | `String` |  | Referrer wallet that owns the referral code |
| `refereeAddress` | `String` | `@unique` | Referee wallet that registered with the referrer's code |
| `referralCode` | `String` |  | Referral code used at registration time |
| `firstTradeAt` | `DateTime?` |  | Set once the referee completes their first trade; null until then |
| `firstTradeKeyId` | `String?` |  | Key (creator id) of the trade that triggered the first-trade reward |
| `createdAt` | `DateTime` | `@default(now())` |  |
| `updatedAt` | `DateTime` | `@updatedAt` |  |
| `hold` | [`ReferralHold?`](#referralhold) |  |  |

**Model attributes**

- `@@index([referrerAddress, createdAt])`
- `@@index([referrerAddress])`

### ReferralEvent

Referral fee earnings indexed from the on-chain `referral_fee_paid` event. One row per fee payment. `walletAddress` is the referrer who earned the fee; `keyId`/`creatorId` identify the key trade that generated it.

| Field | Type | Attributes | Description |
| --- | --- | --- | --- |
| `id` | `String` | `@id @default(cuid())` |  |
| `walletAddress` | `String` |  | Referrer wallet that earned this fee |
| `keyId` | `String` |  | Key (creator id) whose trade generated the fee |
| `creatorId` | `String?` |  | Optional denormalised creator id for joins |
| `refereeAddress` | `String?` |  | Referred wallet whose trade generated the fee. Null for fees that were not attributed to a specific referee (e.g. raw on-chain events). |
| `amount` | `Decimal` |  | Fee amount in XLM (legacy; kept for rolling-deploy compatibility). |
| `amountStroops` | `BigInt?` |  | Fee amount in integer stroops (1 XLM = 10^7 stroops). Source of truth for reward arithmetic and reconstruction of `amount`. |
| `tierMultiplier` | `Float` | `@default(1.0)` | Tier multiplier applied at the time of this reward (legacy float 1.0, 1.5, or 2.0; kept for rolling-deploy compatibility). |
| `tierMultiplierBps` | `Int` | `@default(10000)` | Tier multiplier in basis points (10000 = 1x, 15000 = 1.5x, 20000 = 2x). |
| `txHash` | `String?` |  | Transaction correlation |
| `eventIndex` | `Int?` |  |  |
| `createdAt` | `DateTime` | `@default(now())` |  |

**Model attributes**

- `@@index([walletAddress, createdAt])`
- `@@index([keyId])`
- `@@index([refereeAddress])`

### ReferralTier

Current referral tier state for a wallet, derived from on-chain `ReferralTierUpgraded` events (#1034). One row per referrer. `tier` is the highest tier reached, `cumulativeVolume` the total referred volume that earned it, and `lastUpgradedAt` the timestamp of the most recent upgrade.

| Field | Type | Attributes | Description |
| --- | --- | --- | --- |
| `id` | `String` | `@id @default(cuid())` |  |
| `walletAddress` | `String` | `@unique` | Referrer wallet whose tier is tracked |
| `tier` | `Int` | `@default(1)` | Highest referral tier reached (1, 2 or 3) |
| `cumulativeVolume` | `Decimal` | `@default(0) @db.Decimal(20, 7)` | Cumulative referred volume in XLM |
| `lastUpgradedAt` | `DateTime?` |  | When the wallet last upgraded tiers |
| `createdAt` | `DateTime` | `@default(now())` |  |
| `updatedAt` | `DateTime` | `@updatedAt` |  |

**Model attributes**

- `@@index([tier])`
- `@@map("referral_tiers")`

### ReferralTierEvent

Append-only history of referral tier upgrades (#1034). One row per `ReferralTierUpgraded` event. The `(txHash, eventIndex)` pair is unique so replaying the same chain event is idempotent and never records a duplicate upgrade.

| Field | Type | Attributes | Description |
| --- | --- | --- | --- |
| `id` | `String` | `@id @default(cuid())` |  |
| `walletAddress` | `String` |  | Referrer wallet that upgraded |
| `previousTier` | `Int` |  |  |
| `newTier` | `Int` |  |  |
| `cumulativeVolume` | `Decimal` | `@db.Decimal(20, 7)` | Cumulative referred volume in XLM at the time of the upgrade |
| `ledger` | `Int` |  | Chain correlation |
| `txHash` | `String` |  |  |
| `eventIndex` | `Int` |  |  |
| `occurredAt` | `DateTime` |  | On-chain event timestamp |
| `createdAt` | `DateTime` | `@default(now())` |  |

**Model attributes**

- `@@unique([txHash, eventIndex])`
- `@@index([walletAddress, occurredAt(sort: Desc)])`
- `@@map("referral_tier_events")`

### ReferralEarning

Referral reward earnings indexed from the on-chain `ReferralRewardDistributed` event (#1057).  One row per distributed reward. `referrerWallet` is the wallet that earned the reward; `sourceWallet` is the referred wallet whose activity generated it; `tier` is the referral tier (1 = direct, 2 = second level, 3 = third level). The `(txHash, eventIndex)` pair is unique so replaying the same chain event is idempotent and never double-counts earnings.

| Field | Type | Attributes | Description |
| --- | --- | --- | --- |
| `id` | `String` | `@id @default(cuid())` |  |
| `referrerWallet` | `String` |  | Wallet that earned the reward |
| `sourceWallet` | `String` |  | Referred wallet whose activity generated the reward |
| `tier` | `Int` |  | Referral tier (1, 2 or 3) |
| `amount` | `Decimal` | `@db.Decimal(20, 7)` | Reward amount in XLM (legacy; kept for rolling-deploy compatibility). |
| `amountStroops` | `BigInt?` |  | Reward amount in integer stroops. Source of truth for reward sums. |
| `ledger` | `Int` |  | Chain correlation |
| `txHash` | `String` |  |  |
| `eventIndex` | `Int` |  |  |
| `earnedAt` | `DateTime` |  | Event timestamp on-chain |
| `createdAt` | `DateTime` | `@default(now())` |  |

**Model attributes**

- `@@unique([txHash, eventIndex])`
- `@@index([referrerWallet, earnedAt(sort: Desc)])`
- `@@index([referrerWallet, tier])`
- `@@index([sourceWallet])`
- `@@map("referral_earnings")`

### ReferralHold

Abuse-detection verdict for a referral (#1241). At most one per referral. While PENDING, every reward the referral earns is withheld as a `ReferralHoldReward` row; releasing the hold pays them all, once. Once RELEASED later trades pay normally, and once REJECTED they never pay.

| Field | Type | Attributes | Description |
| --- | --- | --- | --- |
| `id` | `String` | `@id @default(cuid())` |  |
| `referralId` | `String` | `@unique` |  |
| `referral` | [`Referral`](#referral) | `@relation(fields: [referralId], references: [id], onDelete: Cascade)` |  |
| `reason` | `String` |  | Machine-readable rule that fired (SELF_REFERRAL, SHARED_FUNDING_SOURCE, LINKED_WALLETS, FUNDING_CLUSTER). |
| `status` | `ReferralHoldStatus` | `@default(PENDING)` |  |
| `details` | `Json?` |  | Evidence for reviewers (funder address, cluster size, window). |
| `referrerAddress` | `String` |  |  |
| `refereeAddress` | `String` |  |  |
| `resolvedBy` | `String?` |  |  |
| `resolvedAt` | `DateTime?` |  |  |
| `createdAt` | `DateTime` | `@default(now())` |  |
| `updatedAt` | `DateTime` | `@updatedAt` |  |
| `rewards` | [`ReferralHoldReward[]`](#referralholdreward) |  |  |

**Model attributes**

- `@@index([status, createdAt])`

### ReferralHoldReward

One reward withheld by a PENDING `ReferralHold` (#1241): everything needed to write the `ReferralEvent` fee row if an admin releases the hold.

| Field | Type | Attributes | Description |
| --- | --- | --- | --- |
| `id` | `String` | `@id @default(cuid())` |  |
| `holdId` | `String` |  |  |
| `hold` | [`ReferralHold`](#referralhold) | `@relation(fields: [holdId], references: [id], onDelete: Cascade)` |  |
| `keyId` | `String` |  |  |
| `rewardXlm` | `Decimal` | `@db.Decimal(20, 7)` | Reward amount in XLM (legacy; kept for rolling-deploy compatibility). |
| `rewardStroops` | `BigInt?` |  | Reward amount in integer stroops. Source of truth for reward totals. |
| `tierMultiplier` | `Float` | `@default(1.0)` | Tier multiplier in effect when the reward was earned (legacy float). |
| `tierMultiplierBps` | `Int` | `@default(10000)` | Tier multiplier in basis points (10000 = 1x, 15000 = 1.5x, 20000 = 2x). |
| `txHash` | `String?` |  |  |
| `eventIndex` | `Int?` |  |  |
| `tradedAt` | `DateTime` |  |  |
| `createdAt` | `DateTime` | `@default(now())` |  |

**Model attributes**

- `@@index([holdId])`

### WalletFundingSource

Cached account funding source: the account that issued the `create_account` operation which first funded a wallet (#1241). Only resolved lookups are stored. Used by referral abuse detection.

| Field | Type | Attributes | Description |
| --- | --- | --- | --- |
| `id` | `String` | `@id @default(cuid())` |  |
| `address` | `String` | `@unique` |  |
| `funder` | `String` |  |  |
| `fundedAt` | `DateTime` |  |  |
| `fetchedAt` | `DateTime` | `@default(now())` |  |

**Model attributes**

- `@@index([funder, fundedAt])`

## reputation.prisma

[Schema source](../../prisma/schema/reputation.prisma)

### CreatorReputation

| Field | Type | Attributes | Description |
| --- | --- | --- | --- |
| `id` | `String` | `@id @default(cuid())` |  |
| `creatorId` | `String` | `@unique` |  |
| `currentScore` | `Int` | `@default(0)` |  |
| `tier` | `String` | `@default("IRON")` | IRON, BRONZE, SILVER, GOLD, PLATINUM |
| `keyLaunches` | `Int` | `@default(0)` | Breakdown of reputation factors Number of new keys launched |
| `milestonesReached` | `Int` | `@default(0)` | Number of supply milestones reached |
| `governanceVotes` | `Int` | `@default(0)` | Number of governance votes cast |
| `deprecations` | `Int` | `@default(0)` | Number of keys deprecated |
| `lastUpdatedAt` | `DateTime` | `@updatedAt` |  |
| `createdAt` | `DateTime` | `@default(now())` |  |
| `history` | [`CreatorReputationHistory[]`](#creatorreputationhistory) |  |  |

**Model attributes**

- `@@index([creatorId])`
- `@@index([currentScore(sort: Desc)])`
- `@@index([tier])`

### CreatorReputationHistory

| Field | Type | Attributes | Description |
| --- | --- | --- | --- |
| `id` | `String` | `@id @default(cuid())` |  |
| `reputationId` | `String` |  |  |
| `creatorId` | `String` |  |  |
| `score` | `Int` |  |  |
| `tier` | `String` |  |  |
| `ledger` | `Int` |  |  |
| `txHash` | `String?` |  |  |
| `eventType` | `String` |  | KEY_LAUNCHED, MILESTONE_REACHED, GOVERNANCE_VOTE, KEY_DEPRECATED, etc. |
| `recordedAt` | `DateTime` | `@default(now())` |  |
| `reputation` | [`CreatorReputation`](#creatorreputation) | `@relation(fields: [reputationId], references: [id], onDelete: Cascade)` |  |

**Model attributes**

- `@@unique([ledger, txHash, eventType])`
- `@@index([creatorId])`
- `@@index([reputationId])`
- `@@index([recordedAt(sort: Desc)])`

## retention.prisma

[Schema source](../../prisma/schema/retention.prisma)

### RetentionRun

| Field | Type | Attributes | Description |
| --- | --- | --- | --- |
| `id` | `String` | `@id @default(cuid())` |  |
| `tableName` | `String` |  |  |
| `rowsDeleted` | `Int` | `@default(0)` |  |
| `dryRun` | `Boolean` | `@default(false)` |  |
| `error` | `String?` |  |  |
| `createdAt` | `DateTime` | `@default(now())` |  |

**Model attributes**

- `@@index([tableName, createdAt])`
- `@@map("retention_runs")`

## revenue.prisma

[Schema source](../../prisma/schema/revenue.prisma)

### CreatorRevenueEvent

Idempotent creator revenue ledger populated by indexers and confirmed claims.

| Field | Type | Attributes | Description |
| --- | --- | --- | --- |
| `id` | `String` | `@id @default(cuid())` |  |
| `wallet` | `String` |  |  |
| `type` | `String` |  |  |
| `amount` | `Decimal` | `@db.Decimal(30, 0)` |  |
| `timestamp` | `DateTime` |  |  |
| `txHash` | `String` |  |  |
| `eventIndex` | `Int` | `@default(0)` |  |
| `sources` | `Json?` |  |  |
| `createdAt` | `DateTime` | `@default(now())` |  |

**Model attributes**

- `@@unique([txHash, eventIndex])`
- `@@index([wallet, timestamp(sort: Desc), id(sort: Desc)])`
- `@@map("creator_revenue_events")`

### RevenueCycle

One distribution cycle of the protocol revenue pool. Finalized (snapshot) when the cycle first ends and is read/claimed — kept as an audit trail of the fees aggregated into the pool for that window.

| Field | Type | Attributes | Description |
| --- | --- | --- | --- |
| `id` | `String` | `@id @default(cuid())` |  |
| `cycleIndex` | `Int` | `@unique` | Zero-based index of the cycle since the protocol epoch. |
| `startsAt` | `DateTime` |  |  |
| `endsAt` | `DateTime` |  |  |
| `totalFeesXlm` | `Decimal` | `@default(0) @db.Decimal(20, 7)` | Protocol trading fees aggregated into the pool for this cycle. |
| `distributedXlm` | `Decimal` | `@default(0) @db.Decimal(20, 7)` | Running total of amounts claimed out of this cycle's pool. |
| `createdAt` | `DateTime` | `@default(now())` |  |
| `updatedAt` | `DateTime` | `@updatedAt` |  |
| `claims` | [`RevenueClaim[]`](#revenueclaim) |  |  |

**Model attributes**

- `@@index([startsAt])`

### RevenueClaim

A wallet's claim against a finalized revenue cycle. The unique (cycleId, wallet) constraint rejects double-claims within the same cycle.

| Field | Type | Attributes | Description |
| --- | --- | --- | --- |
| `id` | `String` | `@id @default(cuid())` |  |
| `cycleId` | `String` |  |  |
| `wallet` | `String` |  |  |
| `entitledAmountXlm` | `Decimal` | `@db.Decimal(20, 7)` |  |
| `claimedAt` | `DateTime?` |  |  |
| `createdAt` | `DateTime` | `@default(now())` |  |
| `cycle` | [`RevenueCycle`](#revenuecycle) | `@relation(fields: [cycleId], references: [id], onDelete: Cascade)` |  |

**Model attributes**

- `@@unique([cycleId, wallet])`
- `@@index([wallet])`

### ProtocolRevenueDistribution

A protocol revenue distribution recorded from the protocol_revenue_distributed contract event (#875).

| Field | Type | Attributes | Description |
| --- | --- | --- | --- |
| `id` | `String` | `@id @default(cuid())` |  |
| `distributionId` | `String` | `@unique` |  |
| `totalDistributed` | `Decimal` | `@db.Decimal(20, 7)` |  |
| `stakerCount` | `Int` |  |  |
| `snapshotId` | `String` |  |  |
| `ledger` | `Int` |  |  |
| `txHash` | `String` |  |  |
| `distributedAt` | `DateTime` |  |  |
| `createdAt` | `DateTime` | `@default(now())` |  |
| `shares` | [`ProtocolRevenueShare[]`](#protocolrevenueshare) |  |  |

**Model attributes**

- `@@unique([ledger, txHash])`
- `@@index([distributedAt(sort: Desc)])`

### ProtocolRevenueShare

The amount a single staker wallet received from a distribution (#875).

| Field | Type | Attributes | Description |
| --- | --- | --- | --- |
| `id` | `String` | `@id @default(cuid())` |  |
| `distributionId` | `String` |  |  |
| `wallet` | `String` |  |  |
| `amount` | `Decimal` | `@db.Decimal(20, 7)` |  |
| `createdAt` | `DateTime` | `@default(now())` |  |
| `distribution` | [`ProtocolRevenueDistribution`](#protocolrevenuedistribution) | `@relation(fields: [distributionId], references: [id], onDelete: Cascade)` |  |

**Model attributes**

- `@@unique([distributionId, wallet])`
- `@@index([wallet])`

### RevenueDistribution

A creator-key revenue distribution indexed from RevenueDistributed.

| Field | Type | Attributes | Description |
| --- | --- | --- | --- |
| `id` | `String` | `@id @default(cuid())` |  |
| `keyId` | `String` |  |  |
| `chainDistributionId` | `String?` |  |  |
| `amount` | `Decimal` | `@db.Decimal(20, 7)` |  |
| `holderCount` | `Int` |  |  |
| `ledger` | `Int` |  |  |
| `txHash` | `String` |  |  |
| `eventIndex` | `Int` | `@default(0)` |  |
| `distributedAt` | `DateTime` |  |  |
| `createdAt` | `DateTime` | `@default(now())` |  |
| `shares` | [`RevenueDistributionShare[]`](#revenuedistributionshare) |  |  |
| `claims` | [`RevenueShareClaim[]`](#revenueshareclaim) |  |  |

**Model attributes**

- `@@unique([ledger, txHash, eventIndex])`
- `@@unique([keyId, chainDistributionId])`
- `@@index([keyId, distributedAt(sort: Desc), id(sort: Desc)])`
- `@@map("revenue_distributions")`

### RevenueDistributionShare

A wallet's claimable allocation at the time a key distribution was made.

| Field | Type | Attributes | Description |
| --- | --- | --- | --- |
| `id` | `String` | `@id @default(cuid())` |  |
| `distributionId` | `String` |  |  |
| `wallet` | `String` |  |  |
| `amount` | `Decimal` | `@db.Decimal(20, 7)` |  |
| `createdAt` | `DateTime` | `@default(now())` |  |
| `distribution` | [`RevenueDistribution`](#revenuedistribution) | `@relation(fields: [distributionId], references: [id], onDelete: Cascade)` |  |
| `claims` | [`RevenueShareClaim[]`](#revenueshareclaim) |  |  |

**Model attributes**

- `@@unique([distributionId, wallet])`
- `@@index([wallet])`
- `@@map("revenue_distribution_shares")`

### RevenueShareClaim

An indexed on-chain RevenueShareClaimed event.

| Field | Type | Attributes | Description |
| --- | --- | --- | --- |
| `id` | `String` | `@id @default(cuid())` |  |
| `distributionId` | `String` |  |  |
| `shareId` | `String` |  |  |
| `wallet` | `String` |  |  |
| `amount` | `Decimal` | `@db.Decimal(20, 7)` |  |
| `ledger` | `Int` |  |  |
| `txHash` | `String` |  |  |
| `eventIndex` | `Int` | `@default(0)` |  |
| `claimedAt` | `DateTime` |  |  |
| `createdAt` | `DateTime` | `@default(now())` |  |
| `distribution` | [`RevenueDistribution`](#revenuedistribution) | `@relation(fields: [distributionId], references: [id], onDelete: Cascade)` |  |
| `share` | [`RevenueDistributionShare`](#revenuedistributionshare) | `@relation(fields: [shareId], references: [id], onDelete: Cascade)` |  |

**Model attributes**

- `@@unique([ledger, txHash, eventIndex])`
- `@@index([distributionId, wallet])`
- `@@map("revenue_share_claims")`

## roadmap.prisma

[Schema source](../../prisma/schema/roadmap.prisma)

### RoadmapMilestone

| Field | Type | Attributes | Description |
| --- | --- | --- | --- |
| `id` | `String` | `@id @default(cuid())` |  |
| `keyId` | `String` |  |  |
| `title` | `String` |  |  |
| `description` | `String?` |  |  |
| `status` | `RoadmapMilestoneStatus` | `@default(PLANNED)` |  |
| `position` | `Int` | `@default(0)` |  |
| `targetDate` | `DateTime?` |  |  |
| `revisedDate` | `DateTime?` |  |  |
| `delayReason` | `String?` |  |  |
| `completedAt` | `DateTime?` |  |  |
| `createdAt` | `DateTime` | `@default(now())` |  |
| `updatedAt` | `DateTime` | `@updatedAt` |  |
| `reactions` | [`MilestoneReaction[]`](#milestonereaction) |  |  |

**Model attributes**

- `@@index([keyId, position])`
- `@@map("roadmap_milestones")`

### MilestoneReaction

| Field | Type | Attributes | Description |
| --- | --- | --- | --- |
| `id` | `String` | `@id @default(cuid())` |  |
| `milestoneId` | `String` |  |  |
| `walletAddress` | `String` |  |  |
| `reaction` | `String` |  |  |
| `createdAt` | `DateTime` | `@default(now())` |  |
| `milestone` | [`RoadmapMilestone`](#roadmapmilestone) | `@relation(fields: [milestoneId], references: [id], onDelete: Cascade)` |  |

**Model attributes**

- `@@unique([milestoneId, walletAddress])`
- `@@index([milestoneId])`
- `@@map("milestone_reactions")`

## scheduled-transfer.prisma

[Schema source](../../prisma/schema/scheduled-transfer.prisma)

### ScheduledTransfer

Scheduled key transfer read model and replay-safe event journal (#1268).

| Field | Type | Attributes | Description |
| --- | --- | --- | --- |
| `id` | `String` | `@id` |  |
| `sender` | `String` |  |  |
| `recipient` | `String` |  |  |
| `keyId` | `String` | `@map("key_id")` |  |
| `amount` | `String` |  |  |
| `releaseLedger` | `Int` | `@map("release_ledger")` |  |
| `status` | `String` | `@default("pending")` |  |
| `scheduledLedger` | `Int` | `@map("scheduled_ledger")` |  |
| `scheduledAt` | `DateTime` | `@map("scheduled_at")` |  |
| `completedAt` | `DateTime?` | `@map("completed_at")` |  |
| `createdAt` | `DateTime` | `@default(now()) @map("created_at")` |  |
| `updatedAt` | `DateTime` | `@updatedAt @map("updated_at")` |  |

**Model attributes**

- `@@index([sender, scheduledLedger, id])`
- `@@index([recipient, scheduledLedger, id])`
- `@@index([keyId])`
- `@@index([status, releaseLedger])`
- `@@map("scheduled_transfers")`

### ScheduledTransferEvent

No FK to the read model: terminal events can arrive ahead of their schedule.

| Field | Type | Attributes | Description |
| --- | --- | --- | --- |
| `id` | `String` | `@id @default(cuid())` |  |
| `transferId` | `String` | `@map("transfer_id")` |  |
| `status` | `String` |  |  |
| `txHash` | `String` | `@map("tx_hash")` |  |
| `eventIndex` | `Int` | `@map("event_index")` |  |
| `ledger` | `Int` |  |  |
| `occurredAt` | `DateTime` | `@map("occurred_at")` |  |

**Model attributes**

- `@@unique([txHash, eventIndex])`
- `@@index([transferId, ledger, eventIndex])`
- `@@map("scheduled_transfer_events")`

## schema.prisma

[Schema source](../../prisma/schema/schema.prisma)

### OutboxEvent

| Field | Type | Attributes | Description |
| --- | --- | --- | --- |
| `id` | `String` | `@id @default(cuid())` |  |
| `type` | `String` |  |  |
| `payload` | `Json` |  |  |
| `requestId` | `String?` |  |  |
| `createdAt` | `DateTime` | `@default(now())` |  |
| `publishedAt` | `DateTime?` |  |  |
| `attempts` | `Int` | `@default(0)` |  |
| `priority` | `String` | `@default("normal")` | Dispatch priority: "critical" &#124; "normal" &#124; "bulk" (#1341). Critical events are always fetched first; bulk events are capped per poll cycle. |

**Model attributes**

- `@@index([type])`
- `@@index([publishedAt])`
- `@@index([createdAt])`

### WalletReputation

| Field | Type | Attributes | Description |
| --- | --- | --- | --- |
| `address` | `String` | `@id` |  |
| `score` | `Int` | `@default(0)` |  |
| `flags` | `String` | `@default("")` | Comma-separated flag names |
| `updatedAt` | `DateTime` | `@updatedAt` |  |

**Model attributes**

- `@@index([score(sort: Desc)])`
- `@@index([flags])`

### Gift

| Field | Type | Attributes | Description |
| --- | --- | --- | --- |
| `id` | `String` | `@id @default(cuid())` |  |
| `txHash` | `String` | `@unique` |  |
| `keyId` | `String` |  |  |
| `quantity` | `Int` |  |  |
| `sender` | `String` |  |  |
| `recipient` | `String` |  |  |
| `message` | `String` | `@default("") @db.VarChar(140)` |  |
| `seenAt` | `DateTime?` |  |  |
| `createdAt` | `DateTime` | `@default(now())` |  |

**Model attributes**

- `@@index([recipient, seenAt])`
- `@@index([sender])`

## screener.prisma

[Schema source](../../prisma/schema/screener.prisma)

### SavedScreen

User-saved screener filter configuration (#1312). Limited to 20 saved screens per wallet in ScreenerService.

| Field | Type | Attributes | Description |
| --- | --- | --- | --- |
| `id` | `String` | `@id @default(cuid())` |  |
| `wallet` | `String` |  |  |
| `name` | `String` |  |  |
| `rules` | `Json` |  |  |
| `sort` | `Json?` |  |  |
| `createdAt` | `DateTime` | `@default(now())` |  |
| `updatedAt` | `DateTime` | `@updatedAt` |  |

**Model attributes**

- `@@index([wallet, createdAt(sort: Desc)])`
- `@@map("saved_screens")`

## sell-block.prisma

[Schema source](../../prisma/schema/sell-block.prisma)

### SellBlock

A sell blocked by the contract because the key was bought in the same ledger.

| Field | Type | Attributes | Description |
| --- | --- | --- | --- |
| `id` | `String` | `@id @default(cuid())` |  |
| `wallet` | `String` |  |  |
| `keyId` | `String` |  |  |
| `amount` | `String` |  |  |
| `ledger` | `Int` |  |  |
| `txHash` | `String` |  |  |
| `eventIndex` | `Int` |  |  |
| `createdAt` | `DateTime` | `@default(now())` |  |

**Model attributes**

- `@@unique([txHash, eventIndex])`
- `@@index([wallet, ledger])`
- `@@index([createdAt])`
- `@@map("sell_blocks")`

## session-activity.prisma

[Schema source](../../prisma/schema/session-activity.prisma)

### SessionActivity

| Field | Type | Attributes | Description |
| --- | --- | --- | --- |
| `id` | `String` | `@id @default(cuid())` |  |
| `wallet` | `String` |  |  |
| `ip` | `String` |  |  |
| `userAgent` | `String?` |  |  |
| `method` | `String` |  |  |
| `endpoint` | `String` |  |  |
| `statusCode` | `Int` |  |  |
| `timestamp` | `DateTime` | `@default(now())` |  |

**Model attributes**

- `@@index([wallet, timestamp(sort: Desc)])`
- `@@index([wallet, ip])`
- `@@index([timestamp(sort: Desc)])`
- `@@map("session_activity")`

### SecurityFlag

| Field | Type | Attributes | Description |
| --- | --- | --- | --- |
| `id` | `String` | `@id @default(cuid())` |  |
| `wallet` | `String` |  |  |
| `ip` | `String?` |  |  |
| `userAgent` | `String?` |  |  |
| `endpoint` | `String?` |  |  |
| `reason` | `String` |  |  |
| `details` | `Json?` |  |  |
| `createdAt` | `DateTime` | `@default(now())` |  |

**Model attributes**

- `@@index([wallet, reason])`
- `@@index([createdAt(sort: Desc)])`
- `@@map("security_flags")`

## social-metadata.prisma

[Schema source](../../prisma/schema/social-metadata.prisma)

### CreatorSocialMetadata

| Field | Type | Attributes | Description |
| --- | --- | --- | --- |
| `id` | `String` | `@id @default(cuid())` |  |
| `creatorId` | `String` | `@unique` |  |
| `displayName` | `String?` |  |  |
| `bio` | `String?` |  |  |
| `avatarCid` | `String?` |  |  |
| `avatarUrl` | `String?` |  |  |
| `socialLinks` | `Json?` |  |  |
| `sourceLedger` | `Int?` |  |  |
| `sourceTxHash` | `String?` |  |  |
| `sourceEventIndex` | `Int?` |  |  |
| `socialUpdatedAt` | `DateTime?` |  |  |
| `createdAt` | `DateTime` | `@default(now())` |  |
| `updatedAt` | `DateTime` | `@updatedAt` |  |
| `creator` | [`CreatorProfile`](#creatorprofile) | `@relation(fields: [creatorId], references: [id], onDelete: Cascade)` |  |

### SocialMetadataEvent

| Field | Type | Attributes | Description |
| --- | --- | --- | --- |
| `id` | `String` | `@id @default(cuid())` |  |
| `creatorId` | `String` |  |  |
| `txHash` | `String` |  |  |
| `eventIndex` | `Int` |  |  |
| `ledger` | `Int?` |  |  |
| `actor` | `String?` |  |  |
| `displayName` | `String?` |  |  |
| `bio` | `String?` |  |  |
| `avatarCid` | `String?` |  |  |
| `avatarUrl` | `String?` |  |  |
| `socialLinks` | `Json?` |  |  |
| `rawPayload` | `Json?` |  |  |
| `socialUpdatedAt` | `DateTime?` |  |  |
| `indexedAt` | `DateTime` | `@default(now())` |  |
| `creator` | [`CreatorProfile`](#creatorprofile) | `@relation(fields: [creatorId], references: [id], onDelete: Cascade)` |  |

**Model attributes**

- `@@unique([txHash, eventIndex])`
- `@@index([creatorId])`

## social-recovery.prisma

[Schema source](../../prisma/schema/social-recovery.prisma)

### GuardianSet

| Field | Type | Attributes | Description |
| --- | --- | --- | --- |
| `walletAddress` | `String` | `@id` |  |
| `guardians` | `String[]` |  |  |
| `threshold` | `Int` |  |  |
| `delayLedgers` | `Int` | `@default(0)` |  |
| `updatedAt` | `DateTime` | `@updatedAt` |  |

**Model attributes**

- `@@map("guardian_sets")`

### RecoveryRequest

| Field | Type | Attributes | Description |
| --- | --- | --- | --- |
| `id` | `String` | `@id` |  |
| `walletAddress` | `String` |  |  |
| `initiator` | `String` |  |  |
| `newOwner` | `String` |  |  |
| `initiatedLedger` | `Int` |  |  |
| `earliestExecute` | `Int` |  |  |
| `status` | `String` | `@default("pending")` |  |
| `executedAt` | `DateTime?` |  |  |
| `cancelledAt` | `DateTime?` |  |  |
| `createdAt` | `DateTime` | `@default(now())` |  |
| `approvals` | [`RecoveryApproval[]`](#recoveryapproval) |  |  |

**Model attributes**

- `@@index([walletAddress])`
- `@@map("recovery_requests")`

### RecoveryApproval

| Field | Type | Attributes | Description |
| --- | --- | --- | --- |
| `requestId` | `String` |  |  |
| `guardian` | `String` |  |  |
| `approvedAt` | `DateTime` | `@default(now())` |  |
| `request` | [`RecoveryRequest`](#recoveryrequest) | `@relation(fields: [requestId], references: [id], onDelete: Cascade)` |  |

**Model attributes**

- `@@id([requestId, guardian])`
- `@@map("recovery_approvals")`

### RecoveryNotification

| Field | Type | Attributes | Description |
| --- | --- | --- | --- |
| `id` | `String` | `@id` |  |
| `walletAddress` | `String` |  |  |
| `requestId` | `String` |  |  |
| `priority` | `String` | `@default("high")` |  |
| `channel` | `String` |  |  |
| `deliveredAt` | `DateTime?` |  |  |
| `createdAt` | `DateTime` | `@default(now())` |  |

**Model attributes**

- `@@index([walletAddress])`
- `@@index([requestId])`
- `@@map("recovery_notifications")`

## spotlight-bids.prisma

[Schema source](../../prisma/schema/spotlight-bids.prisma)

### SpotlightBidEvent

| Field | Type | Attributes | Description |
| --- | --- | --- | --- |
| `id` | `String` | `@id @default(cuid())` |  |
| `keyId` | `String` |  |  |
| `bidder` | `String` |  |  |
| `amount` | `Decimal` | `@db.Decimal(30, 7)` |  |
| `eventType` | `String` |  |  |
| `txHash` | `String` |  |  |
| `eventIndex` | `Int` |  |  |
| `ledger` | `Int` |  |  |
| `occurredAt` | `DateTime` |  |  |
| `createdAt` | `DateTime` | `@default(now())` |  |

**Model attributes**

- `@@unique([txHash, eventIndex])`
- `@@index([keyId, occurredAt(sort: Desc)])`
- `@@index([bidder, occurredAt(sort: Desc)])`

## spotlight.prisma

[Schema source](../../prisma/schema/spotlight.prisma)

### Spotlight

| Field | Type | Attributes | Description |
| --- | --- | --- | --- |
| `id` | `String` | `@id @default(cuid())` |  |
| `keyId` | `String` |  |  |
| `winnerWallet` | `String` |  |  |
| `winningBid` | `Decimal` | `@db.Decimal(20, 7)` |  |
| `startsAt` | `DateTime` |  |  |
| `endsAt` | `DateTime` |  |  |
| `createdAt` | `DateTime` | `@default(now())` |  |

**Model attributes**

- `@@index([endsAt])`

## staking-epoch.prisma

[Schema source](../../prisma/schema/staking-epoch.prisma)

### Stake

A single staking position indexed from on-chain StakeCreated events. Unstaking is recorded by setting `removedAt` when a RewardsClaimed event signals the position is closed.  Idempotent via the (txHash, eventIndex) unique constraint so replays are safe.

| Field | Type | Attributes | Description |
| --- | --- | --- | --- |
| `id` | `String` | `@id @default(cuid())` |  |
| `wallet` | `String` |  | Wallet that owns the stake. |
| `keyId` | `String` |  | Creator key the staked tokens belong to. |
| `amount` | `Decimal` | `@db.Decimal(20, 7)` | Amount of tokens staked (Decimal(20,7) = stroop-level precision). |
| `startEpoch` | `Int` |  | Epoch in which this stake was created. |
| `epochsTotal` | `Int?` |  | Total epochs this position is locked for; null means no fixed duration. |
| `removedAt` | `DateTime?` |  | Set when the stake is removed (RewardsClaimed with closePosition=true). |
| `ledger` | `Int` |  | Chain correlation for the creating event |
| `txHash` | `String` |  |  |
| `eventIndex` | `Int` |  |  |
| `createdAt` | `DateTime` | `@default(now())` |  |
| `updatedAt` | `DateTime` | `@updatedAt` |  |

**Model attributes**

- `@@unique([txHash, eventIndex])`
- `@@index([wallet, removedAt])`
- `@@index([keyId])`
- `@@map("stakes")`

### EpochReward

Per-epoch reward distribution record indexed from EpochRewardDistributed events. One row per on-chain distribution event; the (txHash, eventIndex) pair makes replays idempotent.

| Field | Type | Attributes | Description |
| --- | --- | --- | --- |
| `id` | `String` | `@id @default(cuid())` |  |
| `epoch` | `Int` |  | The epoch sequence number this distribution covers. |
| `keyId` | `String` |  | Creator key the rewards are distributed for. |
| `totalDistributed` | `Decimal` | `@db.Decimal(20, 7)` | Total tokens distributed in this epoch for this key. |
| `ledger` | `Int` |  | Chain correlation |
| `txHash` | `String` |  |  |
| `eventIndex` | `Int` |  |  |
| `distributedAt` | `DateTime` |  | On-chain event timestamp. |
| `createdAt` | `DateTime` | `@default(now())` |  |

**Model attributes**

- `@@unique([txHash, eventIndex])`
- `@@index([keyId, epoch])`
- `@@index([epoch])`
- `@@map("epoch_rewards")`

## staking.prisma

[Schema source](../../prisma/schema/staking.prisma)

### StakingMultiplierTier

| Field | Type | Attributes | Description |
| --- | --- | --- | --- |
| `id` | `String` | `@id @default(cuid())` |  |
| `tier` | `Int` | `@unique` |  |
| `name` | `String?` |  |  |
| `lockPeriodSeconds` | `Int` |  | Lock period requirement in seconds. |
| `multiplier` | `Decimal` | `@db.Decimal(10, 4)` | Multiplier value, e.g. 1.0, 1.25, 1.5, 2.0. |
| `createdAt` | `DateTime` | `@default(now())` |  |
| `updatedAt` | `DateTime` | `@updatedAt` |  |

**Model attributes**

- `@@map("staking_multiplier_tiers")`

### StakingPosition

| Field | Type | Attributes | Description |
| --- | --- | --- | --- |
| `id` | `String` | `@id @default(cuid())` |  |
| `wallet` | `String` |  |  |
| `keyId` | `String?` |  |  |
| `amount` | `Decimal` | `@db.Decimal(20, 7)` |  |
| `lockPeriodSeconds` | `Int` | `@default(0)` |  |
| `lockedAt` | `DateTime` | `@default(now())` |  |
| `unlocksAt` | `DateTime?` |  |  |
| `tier` | `Int` | `@default(0)` |  |
| `unstakedAt` | `DateTime?` |  | Set when the position is unstaked; null while the stake is active (#881). |
| `createdAt` | `DateTime` | `@default(now())` |  |
| `updatedAt` | `DateTime` | `@updatedAt` |  |

**Model attributes**

- `@@index([wallet])`
- `@@index([keyId])`
- `@@index([wallet, unstakedAt])`
- `@@map("staking_positions")`

### StakingNft

Tradeable stake receipt NFT (#932).

| Field | Type | Attributes | Description |
| --- | --- | --- | --- |
| `id` | `String` | `@id @default(cuid())` |  |
| `tokenId` | `String` | `@unique` | On-chain token ID (unique per network). |
| `ownerAddress` | `String` |  | Current holder wallet. |
| `keyId` | `String` |  | Creator key the staked tokens belong to. |
| `stakedAmount` | `Decimal` | `@db.Decimal(30, 7)` | Number of creator keys locked in this position. |
| `lockExpiryLedger` | `Int?` |  |  |
| `lockExpiresAt` | `DateTime?` |  |  |
| `burned` | `Boolean` | `@default(false)` |  |
| `burnedAt` | `DateTime?` |  |  |
| `mintLedger` | `Int` |  |  |
| `mintTxHash` | `String` | `@unique` | Mint tx hash — idempotency key for the indexer. |
| `createdAt` | `DateTime` | `@default(now())` |  |
| `updatedAt` | `DateTime` | `@updatedAt` |  |
| `transfers` | [`StakingNftTransfer[]`](#stakingnfttransfer) |  |  |

**Model attributes**

- `@@index([ownerAddress])`
- `@@index([keyId])`
- `@@index([ownerAddress, burned])`
- `@@map("staking_nfts")`

### StakingNftTransfer

Append-only ownership history for a staking NFT (#932).

| Field | Type | Attributes | Description |
| --- | --- | --- | --- |
| `id` | `String` | `@id @default(cuid())` |  |
| `nftId` | `String` |  |  |
| `fromAddress` | `String?` |  | Null on the initial mint. |
| `toAddress` | `String` |  |  |
| `ledger` | `Int` |  |  |
| `txHash` | `String` |  |  |
| `eventIndex` | `Int` |  |  |
| `occurredAt` | `DateTime` |  |  |
| `createdAt` | `DateTime` | `@default(now())` |  |
| `nft` | [`StakingNft`](#stakingnft) | `@relation(fields: [nftId], references: [id], onDelete: Cascade)` |  |

**Model attributes**

- `@@unique([txHash, eventIndex])`
- `@@index([nftId, occurredAt(sort: Desc)])`
- `@@index([toAddress])`
- `@@map("staking_nft_transfers")`

## status.prisma

[Schema source](../../prisma/schema/status.prisma)

### PlatformIncident

| Field | Type | Attributes | Description |
| --- | --- | --- | --- |
| `id` | `String` | `@id @default(cuid())` |  |
| `title` | `String` |  |  |
| `services` | `String[]` |  |  |
| `status` | `String` | `@default("investigating")` |  |
| `impact` | `String` | `@default("minor")` |  |
| `startedAt` | `DateTime` | `@default(now())` |  |
| `resolution` | `String?` |  |  |
| `resolvedAt` | `DateTime?` |  |  |
| `createdBy` | `String?` |  |  |
| `createdAt` | `DateTime` | `@default(now())` |  |
| `updatedAt` | `DateTime` | `@updatedAt` |  |

**Model attributes**

- `@@index([status])`
- `@@index([createdAt])`
- `@@map("platform_incidents")`

### PlatformStatusProbe

| Field | Type | Attributes | Description |
| --- | --- | --- | --- |
| `id` | `String` | `@id @default(cuid())` |  |
| `service` | `String` |  |  |
| `status` | `String` |  |  |
| `latencyMs` | `Int?` |  |  |
| `error` | `String?` |  |  |
| `createdAt` | `DateTime` | `@default(now())` |  |

**Model attributes**

- `@@index([service, createdAt])`
- `@@map("platform_status_probes")`

## support-ticket.prisma

[Schema source](../../prisma/schema/support-ticket.prisma)

### Ticket

| Field | Type | Attributes | Description |
| --- | --- | --- | --- |
| `id` | `String` | `@id @default(cuid())` |  |
| `userId` | `String` |  |  |
| `category` | `String` |  | One of the categories in support.constants.ts. |
| `subject` | `String` |  |  |
| `description` | `String` |  |  |
| `status` | `String` | `@default("open")` | "open" &#124; "waiting" &#124; "resolved" &#124; "closed" |
| `assigneeId` | `String?` |  | Admin id of the agent the ticket is assigned to. |
| `lastMessageAt` | `DateTime` | `@default(now())` |  |
| `resolvedAt` | `DateTime?` |  |  |
| `closedAt` | `DateTime?` |  |  |
| `createdAt` | `DateTime` | `@default(now())` |  |
| `updatedAt` | `DateTime` | `@updatedAt` |  |
| `messages` | [`TicketMessage[]`](#ticketmessage) |  |  |
| `attachments` | [`TicketAttachment[]`](#ticketattachment) |  |  |
| `statusChanges` | [`TicketStatusChange[]`](#ticketstatuschange) |  |  |

**Model attributes**

- `@@index([userId, createdAt])`
- `@@index([status, lastMessageAt])`
- `@@index([assigneeId, status])`
- `@@map("support_tickets")`

### TicketMessage

| Field | Type | Attributes | Description |
| --- | --- | --- | --- |
| `id` | `String` | `@id @default(cuid())` |  |
| `ticketId` | `String` |  |  |
| `authorType` | `String` |  | "user" &#124; "agent" |
| `authorId` | `String` |  | User id for user messages, admin id for agent messages. |
| `body` | `String` |  |  |
| `notifiedAt` | `DateTime?` |  | Set once the user has been emailed about this message, so each agent reply produces at most one notification. |
| `createdAt` | `DateTime` | `@default(now())` |  |
| `ticket` | [`Ticket`](#ticket) | `@relation(fields: [ticketId], references: [id], onDelete: Cascade)` |  |

**Model attributes**

- `@@index([ticketId, createdAt])`
- `@@map("support_ticket_messages")`

### TicketAttachment

| Field | Type | Attributes | Description |
| --- | --- | --- | --- |
| `id` | `String` | `@id @default(cuid())` |  |
| `ticketId` | `String` |  |  |
| `fileName` | `String` |  |  |
| `contentType` | `String` |  | Declared at creation and checked against the bytes at upload. |
| `sizeBytes` | `Int` |  |  |
| `status` | `String` | `@default("pending")` | "pending" until the bytes are uploaded and validated, then "uploaded". |
| `content` | `Bytes?` |  |  |
| `sha256` | `String?` |  |  |
| `uploadedAt` | `DateTime?` |  |  |
| `createdAt` | `DateTime` | `@default(now())` |  |
| `ticket` | [`Ticket`](#ticket) | `@relation(fields: [ticketId], references: [id], onDelete: Cascade)` |  |

**Model attributes**

- `@@index([ticketId])`
- `@@map("support_ticket_attachments")`

### TicketStatusChange

| Field | Type | Attributes | Description |
| --- | --- | --- | --- |
| `id` | `String` | `@id @default(cuid())` |  |
| `ticketId` | `String` |  |  |
| `fromStatus` | `String?` |  |  |
| `toStatus` | `String` |  |  |
| `actorType` | `String` |  | "user" &#124; "agent" &#124; "system" |
| `actorId` | `String?` |  |  |
| `createdAt` | `DateTime` | `@default(now())` |  |
| `ticket` | [`Ticket`](#ticket) | `@relation(fields: [ticketId], references: [id], onDelete: Cascade)` |  |

**Model attributes**

- `@@index([ticketId, createdAt])`
- `@@map("support_ticket_status_changes")`

## tip-content.prisma

[Schema source](../../prisma/schema/tip-content.prisma)

### TipContent

| Field | Type | Attributes | Description |
| --- | --- | --- | --- |
| `id` | `String` | `@id @default(cuid())` |  |
| `tipId` | `String` | `@unique @map("tip_id")` |  |
| `contentHash` | `String` | `@map("content_hash")` |  |
| `content` | `String` |  |  |
| `createdAt` | `DateTime` | `@default(now()) @map("created_at")` |  |

**Model attributes**

- `@@map("tip_content")`

## token-rescue.prisma

[Schema source](../../prisma/schema/token-rescue.prisma)

### TokenRescue

| Field | Type | Attributes | Description |
| --- | --- | --- | --- |
| `id` | `String` | `@id @default(cuid())` |  |
| `token` | `String` |  | Token contract address that was moved. |
| `recipient` | `String` |  | Wallet that received the rescued tokens. |
| `amount` | `BigInt` |  | Rescued amount in the token's base units. |
| `admin` | `String` |  | Admin wallet that executed the rescue. |
| `ledger` | `Int` |  |  |
| `txHash` | `String` |  |  |
| `eventIndex` | `Int` |  |  |
| `indexedAt` | `DateTime` | `@default(now())` |  |

**Model attributes**

- `@@unique([txHash, eventIndex])`
- `@@index([token, ledger(sort: Desc)])`
- `@@map("token_rescues")`

## trade-hourly-stat.prisma

[Schema source](../../prisma/schema/trade-hourly-stat.prisma)

### TradeHourlyStat

| Field | Type | Attributes | Description |
| --- | --- | --- | --- |
| `id` | `String` | `@id @default(cuid())` |  |
| `keyId` | `String` |  |  |
| `bucketStart` | `DateTime` |  |  |
| `trades` | `Int` | `@default(0)` |  |
| `volume` | `Decimal` | `@default(0) @db.Decimal(20, 7)` |  |
| `createdAt` | `DateTime` | `@default(now())` |  |
| `updatedAt` | `DateTime` | `@updatedAt` |  |

**Model attributes**

- `@@unique([keyId, bucketStart])`
- `@@index([keyId, bucketStart])`
- `@@map("trade_hourly_stats")`

## trade-note.prisma

[Schema source](../../prisma/schema/trade-note.prisma)

### TradeNote

| Field | Type | Attributes | Description |
| --- | --- | --- | --- |
| `id` | `String` | `@id @default(cuid())` |  |
| `wallet` | `String` |  |  |
| `txHash` | `String` |  |  |
| `keyId` | `String?` |  |  |
| `body` | `String` |  | AES-256-GCM encrypted note body; never logged or exposed in analytics. |
| `tags` | `String[]` | `@default([])` |  |
| `createdAt` | `DateTime` | `@default(now())` |  |
| `updatedAt` | `DateTime` | `@updatedAt` |  |

**Model attributes**

- `@@unique([wallet, txHash])`
- `@@index([wallet, updatedAt(sort: Desc)])`
- `@@index([wallet, keyId])`
- `@@map("trade_notes")`

## trade.prisma

[Schema source](../../prisma/schema/trade.prisma)

### Trade

| Field | Type | Attributes | Description |
| --- | --- | --- | --- |
| `id` | `String` | `@id @default(cuid())` |  |
| `buyer` | `String` |  |  |
| `creatorId` | `String` |  |  |
| `quantity` | `String` |  |  |
| `price` | `String` |  |  |
| `ledger` | `Int` |  |  |
| `txHash` | `String` |  |  |
| `timestamp` | `DateTime` |  |  |
| `paymentAsset` | `String` | `@default("XLM")` | Payment asset used for this purchase (e.g. 'XLM', 'USDC'). Defaults to 'XLM' for trades recorded before multi-currency support (#934). |
| `type` | `String` | `@default("single")` |  |
| `createdAt` | `DateTime` | `@default(now())` |  |

**Model attributes**

- `@@unique([ledger, txHash, timestamp], name: "ledger_txHash")`
- `@@index([creatorId])`
- `@@index([buyer])`
- `@@index([ledger])`
- `@@index([paymentAsset])`
- `@@index([creatorId, paymentAsset])`
- `@@index([buyer, creatorId, timestamp])`
- `@@index([creatorId, timestamp])`
- `@@index([timestamp])`

## treasury.prisma

[Schema source](../../prisma/schema/treasury.prisma)

### TreasuryBalance

Gross fee inflow per source. A balance only moves when its matching TreasuryInflow row is newly inserted, so replayed events cannot double-count.

| Field | Type | Attributes | Description |
| --- | --- | --- | --- |
| `source` | `String` | `@id` |  |
| `balance` | `Decimal` | `@db.Decimal(40, 0)` |  |
| `updatedAt` | `DateTime` | `@updatedAt` |  |

**Model attributes**

- `@@map("treasury_balance")`

### TreasuryInflow

Append-only log of FeeReceived events. The unique chain position is the idempotency guard for replays.

| Field | Type | Attributes | Description |
| --- | --- | --- | --- |
| `id` | `String` | `@id @default(cuid())` |  |
| `source` | `String` |  |  |
| `amount` | `Decimal` | `@db.Decimal(40, 0)` |  |
| `txHash` | `String` |  |  |
| `eventIndex` | `Int` |  |  |
| `ledger` | `Int` |  |  |
| `occurredAt` | `DateTime` |  |  |
| `createdAt` | `DateTime` | `@default(now())` |  |

**Model attributes**

- `@@unique([txHash, eventIndex])`
- `@@index([source, occurredAt(sort: Desc)])`
- `@@index([occurredAt(sort: Desc)])`
- `@@map("treasury_inflows")`

### TreasuryAllocation

Append-only log of FundsAllocated events (treasury outflows).

| Field | Type | Attributes | Description |
| --- | --- | --- | --- |
| `id` | `String` | `@id @default(cuid())` |  |
| `destination` | `String` |  |  |
| `amount` | `Decimal` | `@db.Decimal(40, 0)` |  |
| `purpose` | `String` |  |  |
| `txHash` | `String` |  |  |
| `eventIndex` | `Int` |  |  |
| `ledger` | `Int` |  |  |
| `occurredAt` | `DateTime` |  |  |
| `createdAt` | `DateTime` | `@default(now())` |  |

**Model attributes**

- `@@unique([txHash, eventIndex])`
- `@@index([occurredAt(sort: Desc)])`
- `@@map("treasury_allocations")`

## trigger-groups.prisma

[Schema source](../../prisma/schema/trigger-groups.prisma)

### TriggerGroup

| Field | Type | Attributes | Description |
| --- | --- | --- | --- |
| `id` | `String` | `@id` |  |
| `wallet` | `String` |  |  |
| `keyId` | `String` |  |  |
| `totalAmount` | `String` |  |  |
| `status` | `String` | `@default("active")` |  |
| `createdAt` | `DateTime` | `@default(now())` |  |
| `updatedAt` | `DateTime` | `@updatedAt` |  |
| `legs` | [`TriggerLeg[]`](#triggerleg) |  |  |

**Model attributes**

- `@@index([wallet, status])`
- `@@index([keyId, status])`
- `@@map("trigger_groups")`

### TriggerLeg

| Field | Type | Attributes | Description |
| --- | --- | --- | --- |
| `id` | `String` | `@id` |  |
| `groupId` | `String` |  |  |
| `type` | `String` |  |  |
| `triggerPrice` | `String` |  |  |
| `status` | `String` | `@default("armed")` |  |
| `firedAt` | `DateTime?` |  |  |
| `lastCheckedAt` | `DateTime?` |  |  |
| `group` | [`TriggerGroup`](#triggergroup) | `@relation(fields: [groupId], references: [id], onDelete: Cascade)` |  |

**Model attributes**

- `@@index([groupId])`
- `@@index([status])`
- `@@map("trigger_legs")`

## twap-snapshot.prisma

[Schema source](../../prisma/schema/twap-snapshot.prisma)

### TwapSnapshot

| Field | Type | Attributes | Description |
| --- | --- | --- | --- |
| `id` | `String` | `@id @default(cuid())` |  |
| `creatorId` | `String` |  | Key ID (CreatorProfile.id) the observation belongs to. |
| `window` | `String` |  | Window the contract computed this TWAP for: "1h" &#124; "4h" &#124; "24h". |
| `twapPrice` | `BigInt` |  | Time-weighted average price in stroops. |
| `observationCount` | `Int` |  | Number of price observations the contract used for this TWAP. |
| `computedAt` | `DateTime` |  | When the contract computed this TWAP (from the event payload). |
| `ledger` | `Int` |  |  |
| `txHash` | `String` |  |  |
| `eventIndex` | `Int` |  |  |
| `indexedAt` | `DateTime` | `@default(now())` |  |

**Model attributes**

- `@@unique([txHash, eventIndex])`
- `@@index([creatorId, window, computedAt(sort: Desc)])`
- `@@index([ledger])`
- `@@map("twap_snapshots")`

## user.prisma

[Schema source](../../prisma/schema/user.prisma)

### User

| Field | Type | Attributes | Description |
| --- | --- | --- | --- |
| `id` | `String` | `@id @default(cuid())` |  |
| `email` | `String` | `@unique` |  |
| `emailVerified` | `Boolean` | `@default(false)` |  |
| `emailVerifiedAt` | `DateTime?` |  |  |
| `passwordHash` | `String` |  |  |
| `firstName` | `String` |  |  |
| `lastName` | `String` |  |  |
| `phoneNumber` | `String?` |  |  |
| `avatar` | `String?` |  |  |
| `createdAt` | `DateTime` | `@default(now())` |  |
| `updatedAt` | `DateTime` | `@updatedAt` |  |
| `stellarWallet` | [`StellarWallet?`](#stellarwallet) |  |  |
| `creatorProfiles` | [`CreatorProfile[]`](#creatorprofile) |  |  |

## vault.prisma

[Schema source](../../prisma/schema/vault.prisma)

### VaultPosition

Keys of one creator that a wallet currently has deposited in the vault.

| Field | Type | Attributes | Description |
| --- | --- | --- | --- |
| `id` | `String` | `@id @default(cuid())` |  |
| `wallet` | `String` |  |  |
| `creatorId` | `String` |  |  |
| `quantity` | `Decimal` | `@default(0) @db.Decimal(20, 7)` |  |
| `createdAt` | `DateTime` | `@default(now())` |  |
| `updatedAt` | `DateTime` | `@updatedAt` |  |

**Model attributes**

- `@@unique([wallet, creatorId])`
- `@@index([wallet])`
- `@@index([creatorId])`

### VaultEventLog

Applied VaultDeposit / VaultWithdraw events. The unique (txHash, eventIndex) makes the indexer idempotent: a replayed event fails to insert here and is skipped, so quantities are never double-counted.

| Field | Type | Attributes | Description |
| --- | --- | --- | --- |
| `id` | `String` | `@id @default(cuid())` |  |
| `eventType` | `String` |  |  |
| `wallet` | `String` |  |  |
| `creatorId` | `String` |  |  |
| `quantity` | `Decimal` | `@db.Decimal(20, 7)` |  |
| `ledger` | `Int` |  |  |
| `txHash` | `String` |  |  |
| `eventIndex` | `Int` |  |  |
| `createdAt` | `DateTime` | `@default(now())` |  |

**Model attributes**

- `@@unique([txHash, eventIndex])`
- `@@index([ledger])`

## vesting.prisma

[Schema source](../../prisma/schema/vesting.prisma)

### VestingSchedule

| Field | Type | Attributes | Description |
| --- | --- | --- | --- |
| `id` | `String` | `@id @default(cuid())` |  |
| `keyId` | `String` |  |  |
| `wallet` | `String` |  |  |
| `totalKeys` | `Decimal` |  |  |
| `startLedger` | `Int` |  |  |
| `endLedger` | `Int` |  |  |
| `claimedKeys` | `Decimal` | `@default(0)` |  |
| `createdAt` | `DateTime` | `@default(now())` |  |
| `updatedAt` | `DateTime` | `@updatedAt` |  |
| `claimHistory` | [`VestingClaimHistory[]`](#vestingclaimhistory) |  |  |

**Model attributes**

- `@@unique([keyId, wallet])`
- `@@index([keyId, wallet])`

### VestingClaimHistory

One row per successful on-chain VestingClaimed event (or optimistic claim). Lets us return a paginated history of past claims with tx hashes.

| Field | Type | Attributes | Description |
| --- | --- | --- | --- |
| `id` | `String` | `@id @default(cuid())` |  |
| `vestingId` | `String` |  | Links back to the parent vesting schedule. |
| `keyId` | `String` |  |  |
| `wallet` | `String` |  |  |
| `claimedAmount` | `String` |  | Keys released in this single claim (stringified Decimal for BigInt safety). |
| `txHash` | `String?` |  | On-chain transaction hash; null for optimistic writes awaiting confirmation. |
| `ledger` | `Int?` |  | Ledger sequence the claim was included in (null until confirmed on-chain). |
| `claimedAt` | `DateTime` | `@default(now())` |  |
| `vesting` | [`VestingSchedule`](#vestingschedule) | `@relation(fields: [vestingId], references: [id])` |  |

**Model attributes**

- `@@index([vestingId])`
- `@@index([keyId, wallet])`
- `@@index([claimedAt(sort: Desc)])`
- `@@map("vesting_claim_history")`

## volume-discount.prisma

[Schema source](../../prisma/schema/volume-discount.prisma)

### VolumeDiscountTier

| Field | Type | Attributes | Description |
| --- | --- | --- | --- |
| `id` | `String` | `@id @default(cuid())` |  |
| `tier` | `Int` | `@unique` |  |
| `name` | `String?` |  |  |
| `volumeThreshold` | `Decimal` | `@db.Decimal(30, 0)` | 30-day rolling volume threshold in stroops (1 XLM = 10^7 stroops). |
| `discountBps` | `Int` |  | Fee discount in basis points (e.g. 100 bps = 1% fee discount). |
| `createdAt` | `DateTime` | `@default(now())` |  |
| `updatedAt` | `DateTime` | `@updatedAt` |  |

**Model attributes**

- `@@map("volume_discount_tiers")`

## wallet.prisma

[Schema source](../../prisma/schema/wallet.prisma)

### StellarWallet

| Field | Type | Attributes | Description |
| --- | --- | --- | --- |
| `id` | `String` | `@id @default(cuid())` |  |
| `address` | `String` | `@unique` |  |
| `user` | [`User`](#user) | `@relation(fields: [userId], references: [id])` |  |
| `userId` | `String` | `@unique` |  |
| `createdAt` | `DateTime` | `@default(now())` |  |
| `updatedAt` | `DateTime` | `@updatedAt` |  |

**Model attributes**

- `@@index([address])`

## watchlist.prisma

[Schema source](../../prisma/schema/watchlist.prisma)

### InvestorWatchlist

| Field | Type | Attributes | Description |
| --- | --- | --- | --- |
| `id` | `String` | `@id @default(cuid())` |  |
| `walletAddress` | `String` |  |  |
| `invoiceId` | `String` |  |  |
| `lastSeen` | `DateTime` | `@default(now())` |  |
| `createdAt` | `DateTime` | `@default(now())` |  |
| `updatedAt` | `DateTime` | `@updatedAt` |  |
| `invoice` | [`Invoice`](#invoice) | `@relation(fields: [invoiceId], references: [id], onDelete: Cascade)` |  |

**Model attributes**

- `@@unique([walletAddress, invoiceId])`
- `@@index([walletAddress])`
- `@@index([invoiceId])`
- `@@map("investor_watchlists")`

## webhook.prisma

[Schema source](../../prisma/schema/webhook.prisma)

### Webhook

| Field | Type | Attributes | Description |
| --- | --- | --- | --- |
| `id` | `String` | `@id @default(cuid())` |  |
| `creatorId` | `String` |  |  |
| `callbackUrl` | `String` |  |  |
| `events` | `WebhookEventType[]` |  |  |
| `isActive` | `Boolean` | `@default(true)` |  |
| `isFailing` | `Boolean` | `@default(false)` |  |
| `createdAt` | `DateTime` | `@default(now())` |  |
| `updatedAt` | `DateTime` | `@updatedAt` |  |
| `events_dispatched` | [`WebhookEvent[]`](#webhookevent) |  |  |

**Model attributes**

- `@@index([creatorId])`
- `@@index([isActive])`

### WebhookEvent

| Field | Type | Attributes | Description |
| --- | --- | --- | --- |
| `id` | `String` | `@id @default(cuid())` |  |
| `webhookId` | `String` |  |  |
| `eventType` | `WebhookEventType` |  |  |
| `payload` | `Json` |  |  |
| `status` | `WebhookEventStatus` | `@default(PENDING)` |  |
| `retryCount` | `Int` | `@default(0)` |  |
| `lastError` | `String?` |  |  |
| `createdAt` | `DateTime` | `@default(now())` |  |
| `updatedAt` | `DateTime` | `@updatedAt` |  |
| `webhook` | [`Webhook`](#webhook) | `@relation(fields: [webhookId], references: [id], onDelete: Cascade)` |  |

**Model attributes**

- `@@index([webhookId])`
- `@@index([status])`

## whitelist.prisma

[Schema source](../../prisma/schema/whitelist.prisma)

### Whitelist

| Field | Type | Attributes | Description |
| --- | --- | --- | --- |
| `id` | `String` | `@id @default(cuid())` |  |
| `address` | `String` |  |  |
| `creatorId` | `String` |  |  |
| `createdAt` | `DateTime` | `@default(now())` |  |

**Model attributes**

- `@@unique([address, creatorId])`
- `@@index([creatorId])`
