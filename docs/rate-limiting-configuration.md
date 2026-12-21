# Rate limiting configuration (defaults, protected endpoints, and error format)

This document describes how the Access Layer server applies rate limiting, what defaults are used, which endpoints are protected by default, and how to interpret/handle rate-limit error responses.

> Note: This codebase currently uses **one global limiter** (no per-endpoint limit overrides via configuration).

## Shared counters (Redis)

Counters are stored in Redis through `src/utils/redis-rate-limit-store.ts`, so several API instances share one limit and counters survive a restart. Each limiter uses its own key prefix (`rl:app:`, `rl:embed:`, `rl:fiat-rates:`). Limits, windows and response headers are unchanged.

When Redis is disabled (`ENABLE_REDIS_CACHE=false`), unreachable, or a command fails, the limiter falls back to per-process memory counters and logs a warning once per outage; it returns to Redis automatically when it recovers. A Redis outage never takes the API down, but while it lasts each instance enforces the limit on its own. The test-mode skip (`NODE_ENV=test`, `MODE=test`, `DISABLE_RATE_LIMIT`) is unchanged.

---

## Where rate limiting is applied

Rate limiting is implemented with [`express-rate-limit`](https://www.npmjs.com/package/express-rate-limit).

- **Middleware:** `src/middlewares/rate.middleware.ts`
- **Mounted in:** `src/app.ts` via `app.use(appRateLimit)`
- **Effect:** the limiter runs for requests after middleware setup and will therefore apply to routes under `/api/v1/...`.

The app also sets:

- `app.set('trust proxy', 1)`

This ensures the limiter keys off the **real client IP** when the server is behind a reverse proxy / load balancer.

---

## Protected endpoints (default)

Because the limiter is mounted globally, these endpoints are protected **by default** simply by being API routes:

### Alert registration

- `POST /api/v1/alerts` (alert creation/registration)

### Webhook registration

- `POST /api/v1/webhooks` (webhook creation/registration)

### Mutation routes

- Any route that **mutates state** (e.g., `POST`, `PUT`, `PATCH`, `DELETE` under `/api/v1/...`) is subject to the global rate limit.

> There are no exceptions implemented in the current rate-limit middleware layer (e.g., no explicit `excludeRoute` / `skip` logic).

---

## Dedicated authentication endpoint limits

Authentication routes have a stricter dedicated limiter implemented in
`src/middlewares/auth-rate-limit.middleware.ts` and mounted in
`src/modules/auth/auth.routes.ts`.

Protected routes:

- `POST /api/v1/auth/login`
- `POST /api/v1/auth/register`
- `POST /api/v1/auth/refresh`
- `POST /api/v1/auth/challenge`
- `/api/v1/auth/passkey/*`

Counters are stored in Redis (sorted-set sliding windows) so limits hold
across API instances. Each route has its own bucket namespace. Requests are
counted by IP and, when present, by account/email or wallet (body fields or
the JWT `wallet`/`sub` claim). A request is rejected if either bucket exceeds
its limit, using the same `429` body and `Retry-After` header as the global
limiter.

| Env var                                   | Default  | Meaning                                                       |
| :---------------------------------------- | :------- | :------------------------------------------------------------ |
| `AUTH_RATE_LIMIT_WINDOW_MS`               | `900000` | Sliding window in milliseconds (15 minutes).                  |
| `AUTH_RATE_LIMIT_MAX`                     | `20`     | Max requests per IP per auth route in the window.             |
| `AUTH_RATE_LIMIT_ACCOUNT_MAX`             | `10`     | Max requests per account/wallet per auth route in the window. |
| `AUTH_RATE_LIMIT_VIOLATION_LOG_THRESHOLD` | `3`      | Rejections from one IP before escalating the security log.    |

Each rejected request is logged as `auth_rate_limit_exceeded`. Once an IP
reaches the violation threshold within the window, it logs
`auth_rate_limit_repeated_violation` with the scope, IP, account, limits and
violation count.

---

## Default limits and time window

The limiter uses the following values (keyed by client IP):

| MODE                                   | Max requests | Window | Units   |
| -------------------------------------- | -----------: | -----: | ------- |
| `production`                           |       `1000` |   `15` | minutes |
| `development` / `test` (anything else) |      `10000` |   `15` | minutes |

Code constants:

- Window size: `RATE_LIMIT_WINDOW_MS = 15 * 60 * 1000`
- Max: `envConfig.MODE === 'production' ? 1000 : 10000`

---

## Headers sent to help clients throttle

The middleware enables standard RFC rate-limit headers:

- `RateLimit-Limit`
- `RateLimit-Remaining`
- `RateLimit-Reset` (Unix epoch seconds)

Legacy `X-RateLimit-*` headers are disabled.

---

## Rate-limit error handling

When the client exceeds the limit, the API responds immediately with:

### HTTP status

- **429 Too Many Requests**

### Response headers

- `Retry-After`: number of **seconds** to wait before retrying

### Response body (JSON shape)

The body follows this schema:

```json
{
   "type": "RATE_LIMIT_EXCEEDED",
   "message": "Too many requests, please try again later.",
   "retryAfterSeconds": 900,
   "timestamp": "2026-05-29T20:00:00.000Z"
}
```

Where:

- `type`: always `"RATE_LIMIT_EXCEEDED"`
- `message`: human-readable guidance
- `retryAfterSeconds`: integer seconds (derived from the fixed window in code)
- `timestamp`: ISO-8601 time the limit was triggered

The error formatter lives at:

- `src/utils/rate-limit-response.utils.ts`

---

## Overriding limits (staging vs production)

### Current behavior (configuration)

The only supported environment-based change is controlled by:

- `MODE`

- `MODE=production` ⇒ `1000` requests / 15 minutes per IP
- `MODE!=production` ⇒ `10000` requests / 15 minutes per IP

The global limiter has no env vars for tuning. The dedicated authentication
limiter is tunable via the `AUTH_RATE_LIMIT_*` variables documented above and
in `.env.example`.

### Per-endpoint overrides

Apart from the dedicated authentication limiter described above, per-endpoint
overrides would require code changes (e.g., additional middleware instances
mounted on specific routers/routes). The global limiter covers the rest of
the API.

---

## Related docs

- [docs/configuration.md](./configuration.md)
- [docs/rate-limiting.md](./rate-limiting.md)
- [docs/error-response.md](./error-response.md)
