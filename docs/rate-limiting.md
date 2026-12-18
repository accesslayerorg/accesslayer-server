# Rate Limiting Configuration

This document outlines the rate limiting mechanisms in place for the Access Layer API, their default thresholds, behavior, and instructions for configuring custom per-endpoint limits.

## Overview

The Access Layer server implements rate limiting to protect the system against resource exhaustion, Denial-of-Service (DoS) attacks, brute-force attempts, and scraper activity.

Rate limiting is implemented using the `express-rate-limit` middleware, which registers a global limiter applied to all incoming API requests (except for health checks and doc serving paths that bypass it or have their own handling).

A few routes additionally mount a stricter per-endpoint limiter on top of the global limiter (see [Custom Per-Endpoint Thresholds](#custom-per-endpoint-thresholds)). A request to one of those routes must satisfy both limits.

- **Middleware Location:** [rate.middleware.ts](file:///c:/Users/PC/Desktop/accesslayer-server/src/middlewares/rate.middleware.ts)
- **Application Setup:** [app.ts](file:///c:/Users/PC/Desktop/accesslayer-server/src/app.ts) (mounted via `app.use(appRateLimit)`)

---

## Default Thresholds

The default rate limit configuration uses a sliding/fixed window rate limiter based on the client IP address.

| Environment                | Limit (Requests) | Window Size | Units   | Description                                                                 |
| :------------------------- | :--------------- | :---------- | :------ | :-------------------------------------------------------------------------- |
| **Production**             | `1,000`          | `15`        | minutes | Standard rate limit for API consumers                                       |
| **Development** / **Test** | `10,000`         | `15`        | minutes | Relaxed rate limit to facilitate local testing and manual integration tests |

The window duration is fixed in code:

- **Default Window:** `15` minutes (`RATE_LIMIT_WINDOW_MS` = `15 * 60 * 1000` milliseconds).
- **Production Limit:** `1,000` requests per window.
- **Development/Test Limit:** `10,000` requests per window.

---

## Standard Rate Limit Headers

Every successful and failed API response includes standard HTTP headers defined by the IETF draft RFC for rate limiting. These headers allow client applications to dynamically adjust their request rates.

| Header Name           | Type    | Description                                                      |
| :-------------------- | :------ | :--------------------------------------------------------------- |
| `RateLimit-Limit`     | Integer | The maximum number of allowed requests in the window.            |
| `RateLimit-Remaining` | Integer | The number of remaining requests allowed in the current window.  |
| `RateLimit-Reset`     | Integer | The time at which the rate limit resets (in Unix epoch seconds). |

> [!NOTE]
> The legacy headers (e.g. `X-RateLimit-*`) are explicitly disabled (`legacyHeaders: false`) to comply with modern API standards.

---

## Rate-Exceeded Response Behavior

When a client exceeds the allowed request threshold, the server rejects the request immediately without hitting controllers or the database.

### Response Metadata

- **HTTP Status Code:** `429 Too Many Requests`
- **Response Headers:**
   - `Retry-After`: The duration in seconds that the client must wait before making another request (e.g., `900` seconds if a client is blocked at the start of a window).

### Response Body

The response returns a JSON object following the API error pattern:

```json
{
   "type": "RATE_LIMIT_EXCEEDED",
   "message": "Too many requests, please try again later.",
   "retryAfterSeconds": 900,
   "timestamp": "2026-05-29T20:00:00.000Z"
}
```

- **`type`**: Always returns `'RATE_LIMIT_EXCEEDED'`.
- **`message`**: A human-readable message instructing the client.
- **`retryAfterSeconds`**: Integer representing the remaining seconds of the block.
- **`timestamp`**: ISO-8601 string of the exact date and time the block occurred.

---

## Authentication Endpoint Rate Limits

The credential endpoints have a dedicated, stricter Redis-backed limiter
(`src/middlewares/auth-rate-limit.middleware.ts`). It is mounted on:

- `POST /api/v1/auth/login`
- `POST /api/v1/auth/register`
- `POST /api/v1/auth/refresh`
- `POST /api/v1/auth/challenge`
- `/api/v1/auth/passkey/*`

Counters use Redis sorted sets so limits are shared across all API
instances, and each route has its own namespace (`login`, `register`,
`refresh`, `challenge`, `passkey`).

### Keying

Each request is counted against two buckets:

- **IP:** the client IP (`req.ip`, with `trust proxy` configured in
  `src/app.ts`).
- **Account / wallet:** when available from the request (`wallet_address`,
  `walletAddress`, `wallet`, `email`, or `account` fields) or from the JWT
  `wallet`/`sub` claim in the `Authorization` header or refresh token body.

A request is rejected if **either** bucket exceeds its limit.

### Defaults

| Variable                                  | Default  | Meaning                                                      |
| :---------------------------------------- | :------- | :----------------------------------------------------------- |
| `AUTH_RATE_LIMIT_WINDOW_MS`               | `900000` | Sliding window in milliseconds (15 minutes).                 |
| `AUTH_RATE_LIMIT_MAX`                     | `20`     | Maximum requests per IP per route in the window.             |
| `AUTH_RATE_LIMIT_ACCOUNT_MAX`             | `10`     | Maximum requests per account/wallet per route in the window. |
| `AUTH_RATE_LIMIT_VIOLATION_LOG_THRESHOLD` | `3`      | Rejections from one IP before escalating the security log.   |

These defaults are stricter than the global limiter (1,000 requests per
15 minutes in production). All four values are validated in
`src/config.schema.ts`.

### Responses and monitoring

Rejected requests return HTTP `429` using the shared rate-limit error format
(`sendRateLimitError`), including the `Retry-After` header. Every rejection is
logged as `auth_rate_limit_exceeded`; once the same IP reaches
`AUTH_RATE_LIMIT_VIOLATION_LOG_THRESHOLD` rejections in the window, the event
is escalated to `auth_rate_limit_repeated_violation` for security monitoring.

---

## Custom Per-Endpoint Thresholds

Most endpoints only use the global limit described above. The endpoints below add a stricter per-endpoint limiter that is evaluated **in addition to** the global limit — a request must satisfy both to succeed.

| Endpoint                                       | Limit | Window       | Key       | Source                                                                                       |
| :--------------------------------------------- | :---- | :----------- | :-------- | :------------------------------------------------------------------------------------------- |
| `GET /v1/rates/xlm`<br>`GET /api/v1/rates/xlm` | `60`  | `60` seconds | Client IP | [rates.routes.ts](file:///c:/Users/PC/Desktop/accesslayer-server/src/routes/rates.routes.ts) |

The authentication routes above also use their own dedicated limiter, in addition to the global limit.

Notes on the fiat-rate limiter:

- Both mounts share a single limiter instance, so requests to `/v1/rates/xlm` and `/api/v1/rates/xlm` draw from the same per-IP budget.
- The limit exists to protect the upstream fiat-rate provider against abuse. Cached responses (`stale: false` or `stale: true`) still count toward the limit.
- Exceeding it returns `429 Too Many Requests` with the standard `RATE_LIMIT_EXCEEDED` body and `retryAfterSeconds: 60`.
- It uses `express-rate-limit`'s default in-memory store, so counters are per server process and reset on restart.

If you are developing new endpoints that are computationally expensive or susceptible to abuse (e.g., wallet authentication, payment initiation, email dispatch, heavy database query searches), you should define custom limits.

### Adding a Custom Rate Limiter

To apply custom rate limits to a specific route or group of routes:

1. Import the configuration and rate limit helpers.
2. Define a dedicated rate limiter instance.
3. Apply the rate limiter as a route middleware.

#### Example implementation:

```typescript
import rateLimit from 'express-rate-limit';
import { envConfig } from '../../config';
import { sendRateLimitError } from '../../utils/rate-limit-response.utils';

// Define the custom window and limit (e.g., 50 requests per 5 minutes)
const CUSTOM_WINDOW_MS = 5 * 60 * 1000;

export const expensiveEndpointLimit = rateLimit({
   windowMs: CUSTOM_WINDOW_MS,
   max: envConfig.MODE === 'production' ? 50 : 500,
   standardHeaders: true,
   legacyHeaders: false,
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

---

## Trust Proxy Configuration

Because the Access Layer is deployed behind load balancers or reverse proxies (like Nginx or Cloudflare), the server is configured to trust upstream proxy headers to correctly identify client IP addresses:

```typescript
app.set('trust proxy', 1);
```

This prevents the rate limiting middleware from rate limiting the proxy's IP address instead of the client's actual IP address.

---

## Related Documentation

- [Configuration Guide](./configuration.md) - Loading environment configurations.
- [Error Code Registry](./ERROR_CODE_REGISTRY.md) - Standard API error shapes.
