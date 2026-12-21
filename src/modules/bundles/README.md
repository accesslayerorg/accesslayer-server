# Key bundle endpoints (draft for #1536)

The server now models a bundle offer separately from indexed BundleTrade history.
One key per creator, 2–10 unique creator-profile IDs, are included in each
bundle. The current GET quote is indicative, uses the existing key pricing
service, and applies discounts to integer stroops per leg, rounding the
discount down.

- POST /api/v1/bundles: authenticated creation with `key_ids`,
  `discount_bps` and ISO `expiry_at`.
- GET /api/v1/bundles/:id: read the bundle and its indicative quote.
- POST /api/v1/bundles/:id/purchase: authenticated, with
  `transaction_xdr` containing one signed `bundle_buy` invocation.
  Transaction expiry may not exceed bundle expiry. The buyer, ordered keys,
  amounts, contract and maximum prices are verified before submission.

The pinned contract revision in contracts-revision.txt implements atomic
`bundle_buy(buyer, items)` with per-leg maximum prices. It has no arbitrary
discount argument or bundle-discount funding mechanism. The endpoint therefore
returns BundleDiscountUnsupported for nonzero discounts; it does not pretend
to settle discounted keys or change indexed holdings off-chain. Maintainer
agreement on an on-chain discount/funding mechanism is required before this
draft is ready to merge. Indicative quotes may also differ from the actual
contract prices (including fees and auctions); mismatches fail the signed
price ceilings instead of silently overcharging.

The intermediate purchasing state prevents concurrent submissions to the
same bundle. Confirmed success marks purchased. A confirmed FAILED RPC result
permits reopening before expiry, because the entire invocation reverted.
Ambiguous transport failures remain purchasing, for periodic reconciliation
against the chain; they never permit another potentially duplicate purchase.
An operator recovery policy for transactions that are never observed is still
needed. The current draft accepts directly buyer-signed transactions only,
not fee-bump or multisig authorization flows.

The local tests cover exact discount arithmetic, schema validation, and
tampered signed envelopes. Database-backed route integration and live
settlement tests remain required before review/merge.
