import rateLimit, { RateLimitRequestHandler } from 'express-rate-limit';
import { envConfig } from '../config';
import { Request, Response } from 'express';
import { sendRateLimitError } from '../utils/rate-limit-response.utils';
import { logger } from '../utils/logger.utils';
import { createRateLimitStore } from '../utils/redis-rate-limit-store';

const RATE_LIMIT_WINDOW_MS = 15 * 60 * 1000;

export const appRateLimit: RateLimitRequestHandler = rateLimit({
   windowMs: RATE_LIMIT_WINDOW_MS,
   max: envConfig.MODE === 'production' ? 1000 : 10000,
   standardHeaders: true,
   legacyHeaders: false,
   // Counters live in Redis so all instances share one limit (#1500).
   store: createRateLimitStore('app'),
   skip: () =>
      process.env.NODE_ENV === 'test' ||
      process.env.DISABLE_RATE_LIMIT === 'true' ||
      envConfig.MODE === 'test',
   handler: (req: Request, res: Response) => {
      logger.warn(
         { requestId: req.requestId, method: req.method, path: req.path },
         'Rate limit exceeded'
      );
      sendRateLimitError(res, RATE_LIMIT_WINDOW_MS / 1000);
   },
});
