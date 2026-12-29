# Rate Limiting Configuration

This guide describes how the Access Layer API limits request rates, the defaults, which endpoints have stricter limits, and the response clients receive when a limit is exceeded.

## Overview

Rate limiting protects the system against resource exhaustion, denial-of-service attacks, brute-force attempts, and scraper activity. It uses [`express-rate-limit`](https://www.npmjs.com/package/express-rate-limit) in three layers:

1. **Global limiter** (`appRateLimit`) applied to every request that passes through the Express app.
2. **Dedicated authentication limiter** on credential routes (`/auth/login`, `/auth/register`, `/auth/refresh`, `/auth/challenge`, `/auth/passkey/*`).
3. **Per-endpoint limiters** on the embed endpoints and the XLM fiat-rate proxy.

A request to an endpoint with a dedicated limiter must satisfy both that limiter and the global limiter.

- **Global middleware:** `src/middlewares/rate.middleware.ts`
- **Auth middleware:** `src/middlewares/auth-rate-limit.middleware.ts`
- **Mounted in:** `src/app.ts` via `app.use(appRateLimit)`
- **Shared counter store:** `src/utils/redis-rate-limit-store.ts`
- **Error helper:** `src/utils/rate-limit-response.utils.ts`

The global limiter runs after authentication-independent middleware and before the routers, so it applies to API routes, health checks, and docs routes alike. There are no route exemptions. It is skipped only in test mode (`NODE_ENV=test`, `MODE=test`) or when `DISABLE_RATE_LIMIT=true`.

The app also sets:

```typescript
app.set('trust proxy', 1);
```

This makes the limiter key off the real client IP when the server runs behind a reverse proxy or load balancer.

## Shared counters (Redis)

The global limiter, the embed limiter, and the fiat-rate limiter store counters in Redis through `src/utils/redis-rate-limit-store.ts`, so several API instances share one limit and counters survive a restart. Each limiter has its own key prefix:

| Limiter            | Prefix           |
| :----------------- | :--------------- |
| Global app limiter | `rl:app:`        |
| Embed endpoints    | `rl:embed:`      |
| XLM fiat rates     | `rl:fiat-rates:` |

When Redis is disabled (`ENABLE_REDIS_CACHE=false`), unreachable, or a command fails, these limiters fall back to per-process memory counters and log a warning once per outage (`rate_limit_store_fallback`). They return to Redis automatically when it recovers (`rate_limit_store_recovered`). A Redis outage never takes the API down, but while it lasts each instance enforces the limit on its own.

The dedicated authentication limiter uses Redis sorted sets directly (prefix `rl:auth:`). When Redis is unavailable, it **fails open** and allows the request through while logging an error. See [Authentication endpoint limits](#authentication-endpoint-limits).

## Default limits and window

The global limiter uses a fixed window keyed by client IP:

| `MODE`                                 | Max requests | Window |
| :------------------------------------- | -----------: | :----- |
| `production`                           |       `1000` | 15 min |
| `development` / `test` (anything else) |      `10000` | 15 min |

Code constants in `src/middlewares/rate.middleware.ts`:

- Window size: `RATE_LIMIT_WINDOW_MS = 15 * 60 * 1000`
- Max: `envConfig.MODE === 'production' ? 1000 : 10000`

The global limiter has no environment variables for tuning. The only environment-based change is `MODE`. The dedicated authentication limiter is tunable via the `AUTH_RATE_LIMIT_*` variables described below.

## Rate-limit headers

Responses from limiters created with `express-rate-limit` (global, embed, fiat rates) include the standard headers:

| Header                | Type    | Description                                                      |
| :-------------------- | :------ | :--------------------------------------------------------------- |
| `RateLimit-Limit`     | Integer | The maximum number of allowed requests in the window.            |
| `RateLimit-Remaining` | Integer | The number of remaining requests allowed in the current window.  |
| `RateLimit-Reset`     | Integer | The time at which the rate limit resets (in Unix epoch seconds). |

Legacy headers such as `X-RateLimit-*` are disabled (`legacyHeaders: false`).

Rejected requests also include `Retry-After` in seconds. The dedicated authentication limiter sets `Retry-After` but does not add the `RateLimit-*` headers.

## Rate-exceeded response behavior

When a client exceeds a limit, the server rejects the request without reaching the controller or database:

- **HTTP status:** `429 Too Many Requests`
- **Headers:** `Retry-After` (seconds until retry)
- **Body:** the shared rate-limit error shape from `sendRateLimitError`:

```json
{
   "type": "RATE_LIMIT_EXCEEDED",
   "message": "Too many requests, please try again later.",
   "retryAfterSeconds": 900,
   "timestamp": "2026-05-29T20:00:00.000Z"
}
```

- `type`: always `"RATE_LIMIT_EXCEEDED"`.
- `message`: human-readable guidance.
- `retryAfterSeconds`: seconds to wait (900 for the global 15-minute window; 60 for the fiat-rate limiter; `AUTH_RATE_LIMIT_WINDOW_MS / 1000` for auth routes).
- `timestamp`: ISO-8601 time of the rejection.

This limiter response is not the standard `{ success: false, error: { code, message } }` error envelope. Other middleware can return a `RATE_LIMIT` error code with the standard envelope (for example, the relay and buy-cooldown checks).

## Authentication endpoint limits

Credential endpoints use a dedicated, stricter Redis-backed sliding-window limiter (`authRateLimit` in `src/middlewares/auth-rate-limit.middleware.ts`). It is mounted in `src/modules/auth/auth.routes.ts` on:

- `POST /api/v1/auth/login`
- `POST /api/v1/auth/register`
- `POST /api/v1/auth/refresh`
- `POST /api/v1/auth/challenge`
- `/api/v1/auth/passkey/*`

Counters use Redis sorted sets so limits are shared across all API instances, and each route has its own namespace (`login`, `register`, `refresh`, `challenge`, `passkey`).

### Keying

Each request is counted against two buckets:

- **IP:** the client IP (`req.ip`, with `trust proxy` configured in `src/app.ts`).
- **Account / wallet:** when available from the request (`wallet_address`, `walletAddress`, `wallet`, `email`, or `account` fields) or from the JWT `wallet`/`sub` claim in the `Authorization` header or refresh token body.

A request is rejected if **either** bucket exceeds its limit.

### Defaults

All four values are validated in `src/config.schema.ts` and documented in `.env.example`.

| Variable                                  | Default  | Meaning                                                      |
| :---------------------------------------- | :------- | :----------------------------------------------------------- |
| `AUTH_RATE_LIMIT_WINDOW_MS`               | `900000` | Sliding window in milliseconds (15 minutes).                 |
| `AUTH_RATE_LIMIT_MAX`                     | `20`     | Maximum requests per IP per route in the window.             |
| `AUTH_RATE_LIMIT_ACCOUNT_MAX`             | `10`     | Maximum requests per account/wallet per route in the window. |
| `AUTH_RATE_LIMIT_VIOLATION_LOG_THRESHOLD` | `3`      | Rejections from one IP before escalating the security log.   |

### Responses and monitoring

Rejected requests return HTTP `429` with the shared rate-limit error format and `Retry-After` header. Every rejection is logged as `auth_rate_limit_exceeded`; once the same IP reaches `AUTH_RATE_LIMIT_VIOLATION_LOG_THRESHOLD` rejections in the window, the event is escalated to `auth_rate_limit_repeated_violation` for security monitoring.

If Redis is unavailable, the auth limiter logs an error and allows the request through (fail open). It never blocks authentication because of a Redis outage.

## Other per-endpoint limits

These limiters are evaluated **in addition to** the global limit. A request must satisfy both to succeed.

| Endpoint                                                                              | Limit | Window       | Key       | Source                                                  |
| :------------------------------------------------------------------------------------ | :---- | :----------- | :-------- | :------------------------------------------------------ |
| `GET /api/v1/embed/keys/:handle/badge.svg`<br>`GET /api/v1/embed/keys/:handle/widget` | `120` | `60` seconds | Client IP | [embed.routes.ts](../src/modules/embed/embed.routes.ts) |
| `GET /v1/rates/xlm`<br>`GET /api/v1/rates/xlm`                                        | `60`  | `60` seconds | Client IP | [rates.routes.ts](../src/modules/rates/rates.routes.ts) |

The embed limiter is skipped in test mode or when `DISABLE_RATE_LIMIT=true`, matching the global limiter.

Notes on the fiat-rate limiter:

- Both mounts share a single limiter instance, so requests to `/v1/rates/xlm` and `/api/v1/rates/xlm` draw from the same per-IP budget.
- The limit exists to protect the upstream fiat-rate provider against abuse. Cached responses (`stale: false` or `stale: true`) still count toward the limit.
- Exceeding it returns `429 Too Many Requests` with the standard `RATE_LIMIT_EXCEEDED` body and `retryAfterSeconds: 60`.
- Counters use the shared Redis store with the `rl:fiat-rates:` prefix and fall back to per-process memory when Redis is unavailable.

### Adding a custom rate limiter

To apply a custom rate limit to a specific route or group of routes:

1. Import `express-rate-limit`, the config, the Redis store helper, and the error helper.
2. Define a dedicated limiter instance with its own store prefix.
3. Mount it as route middleware before the controller.

Example:

```typescript
import rateLimit from 'express-rate-limit';
import { envConfig } from '../../config';
import { sendRateLimitError } from '../../utils/rate-limit-response.utils';
import { createRateLimitStore } from '../../utils/redis-rate-limit-store';

// Define the custom window and limit (e.g., 50 requests per 5 minutes)
const CUSTOM_WINDOW_MS = 5 * 60 * 1000;

export const expensiveEndpointLimit = rateLimit({
   windowMs: CUSTOM_WINDOW_MS,
   max: envConfig.MODE === 'production' ? 50 : 500,
   standardHeaders: true,
   legacyHeaders: false,
   store: createRateLimitStore('expensive'),
   skip: () =>
      process.env.NODE_ENV === 'test' ||
      process.env.DISABLE_RATE_LIMIT === 'true' ||
      envConfig.MODE === 'test',
   handler: (_req, res) => {
      sendRateLimitError(res, CUSTOM_WINDOW_MS / 1000);
   },
});
```

Mount it on your target router:

```typescript
import { Router } from 'express';
import { expensiveEndpointLimit } from './expensive.middleware';

const router = Router();

// Mount custom rate limiter middleware before the controller
router.post(
   '/process-transaction',
   expensiveEndpointLimit,
   processTransactionController
);

export default router;
```

## Related documentation

- [Configuration guide](./configuration.md) — environment variables and validation.
- [Request body size limits](./body-size-limits.md) — the sibling per-route-group request limit.
- [API error response format](./error-response.md) — standard error shapes for non-limiter errors.
- [Error code registry](./ERROR_CODE_REGISTRY.md) — `RATE_LIMIT` error code used by other middleware.
