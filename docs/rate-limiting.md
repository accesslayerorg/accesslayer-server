# Rate Limiting

This guide describes how the Access Layer server applies rate limiting, the
default thresholds, shared Redis counters, per-endpoint and per-wallet limits,
and the error response clients receive.

Rate limiting protects the API against resource exhaustion, denial-of-service
attacks, brute-force attempts, and scraper activity. It is implemented with
[`express-rate-limit`](https://www.npmjs.com/package/express-rate-limit) plus a
Redis-backed sliding-window limiter for wallet-scoped routes.

## Global limiter

- **Middleware:** [`src/middlewares/rate.middleware.ts`](../src/middlewares/rate.middleware.ts)
- **Mounted in:** [`src/app.ts`](../src/app.ts) via `app.use(appRateLimit)`
- **Key:** client IP address

| MODE                                  | Max requests | Window |
| :------------------------------------ | -----------: | -----: |
| `production`                          |       `1000` | 15 min |
| anything else (`development`, `test`) |      `10000` | 15 min |

Code constants: `RATE_LIMIT_WINDOW_MS = 15 * 60 * 1000` and
`max: envConfig.MODE === 'production' ? 1000 : 10000`.

The limiter is skipped when `NODE_ENV=test`, `MODE=test`, or
`DISABLE_RATE_LIMIT=true`. Otherwise it applies to every API route, including
reads and mutations such as `POST /api/v1/alerts` and `POST /api/v1/webhooks`.

The app sets `app.set('trust proxy', 1)` so that behind a reverse proxy or load
balancer the limiter keys off the real client IP, not the proxy IP.

## Shared counters (Redis)

Counters are stored in Redis through
[`src/utils/redis-rate-limit-store.ts`](../src/utils/redis-rate-limit-store.ts),
so several API instances share one limit and counters survive a restart. Each
limiter uses its own key prefix:

| Limiter    | Prefix           |
| :--------- | :--------------- |
| Global app | `rl:app:`        |
| Embed      | `rl:embed:`      |
| Fiat rates | `rl:fiat-rates:` |

Limits, windows and response headers do not change when Redis is used.

When Redis is disabled (`ENABLE_REDIS_CACHE=false`), unreachable, or a command
fails, the limiter falls back to per-process memory counters and logs a warning
once per outage. It returns to Redis automatically when Redis recovers. A
Redis outage never takes the API down, but while it lasts each instance
enforces the limit on its own. The test-mode skip is unchanged.

## Per-endpoint limits

A few routes mount a stricter limiter on top of the global limiter. A request
to one of those routes must satisfy both limits.

| Endpoint                                                                                                       | Limit | Window     | Key       | Prefix           |
| :------------------------------------------------------------------------------------------------------------- | :---- | :--------- | :-------- | :--------------- |
| `GET /v1/rates/xlm`, `GET /api/v1/rates/xlm`                                                                   | `60`  | 60 seconds | Client IP | `rl:fiat-rates:` |
| `GET /api/v1/embed/keys/:handle/badge.svg`, `GET /api/v1/embed/keys/:handle/widget` (also via `/v1/embed/...`) | `120` | 60 seconds | Client IP | `rl:embed:`      |

Notes:

- The fiat-rate limiter in [`src/routes/rates.routes.ts`](../src/modules/rates/rates.routes.ts) is shared by both `/v1/rates/xlm` and `/api/v1/rates/xlm`, so requests to both paths draw from one per-IP budget. Cached responses still count. Exceeding it returns `retryAfterSeconds: 60`. It exists to protect the upstream fiat-rate provider.
- The embed limiter in [`src/modules/embed/embed.routes.ts`](../src/modules/embed/embed.routes.ts) covers the public badge and widget routes. It is skipped in test mode and when `DISABLE_RATE_LIMIT=true`. Creator embed-settings routes (`/creators/:id/embed-settings`) are covered only by the global limiter.

### Per-wallet limits

Mutating wallet-scoped routes also use a Redis sorted-set sliding window keyed
by wallet address (see
[`src/middlewares/wallet-rate-limit.middleware.ts`](../src/middlewares/wallet-rate-limit.middleware.ts)).
The middleware runs after auth, passes requests with no resolved wallet
through, allows internal service calls, and fails open if Redis is unavailable.

| Route                                                             | Limit              | Key prefix       |
| :---------------------------------------------------------------- | :----------------- | :--------------- |
| `POST /api/v1/creators/:id/buy`, `POST /api/v1/creators/:id/sell` | `5` per 10 seconds | `rl:buy:`        |
| `POST /api/v1/keys/:keyId/reports`                                | `5` per hour       | `rl:key-report:` |

No environment variables tune these limits; `MODE` is the only setting that
changes rate limits, and only for the global limiter.

### Adding a custom rate limiter

For a new expensive or abuse-prone route, add a dedicated limiter with its own
Redis key prefix and mount it before the controller:

```typescript
import rateLimit from 'express-rate-limit';
import { envConfig } from '../../config';
import { createRateLimitStore } from '../../utils/redis-rate-limit-store';
import { sendRateLimitError } from '../../utils/rate-limit-response.utils';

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

Mount it on the router before the controller:

```typescript
import { Router } from 'express';
import { expensiveEndpointLimit } from './expensive.middleware';

const router = Router();

router.post(
   '/process-transaction',
   expensiveEndpointLimit,
   processTransactionController
);

export default router;
```

## Headers

Responses from `express-rate-limit` include the standard headers:

| Header                | Description                                               |
| :-------------------- | :-------------------------------------------------------- |
| `RateLimit-Limit`     | Maximum number of allowed requests in the window.         |
| `RateLimit-Remaining` | Remaining requests allowed in the current window.         |
| `RateLimit-Reset`     | Time at which the rate limit resets (Unix epoch seconds). |

Legacy `X-RateLimit-*` headers are disabled (`legacyHeaders: false`).

## Rate-exceeded response

When a client exceeds a limit, the server rejects the request before it reaches
controllers or the database.

- **HTTP status:** `429 Too Many Requests`
- **Header:** `Retry-After` — seconds to wait before retrying
- **Body** (from [`src/utils/rate-limit-response.utils.ts`](../src/utils/rate-limit-response.utils.ts)):

```json
{
   "type": "RATE_LIMIT_EXCEEDED",
   "message": "Too many requests, please try again later.",
   "retryAfterSeconds": 900,
   "timestamp": "2026-05-29T20:00:00.000Z"
}
```

- `type` is always `RATE_LIMIT_EXCEEDED`.
- `retryAfterSeconds` is the configured window in seconds for the global, fiat-rate, and embed limiters; wallet limits report their window length (10 for buys and sells, 3600 for reports).
- `timestamp` is the ISO-8601 time the limit was triggered.

## Related Documentation

- [Configuration Guide](./configuration.md) — environment variables and source precedence.
- [Error Code Registry](./ERROR_CODE_REGISTRY.md) — standard API error shapes.
- [Request Body Size Limits](./body-size-limits.md) — per-route-group body limits.
