import { Router } from 'express';
import {
   httpLogin,
   httpRegisterUserWithPassword,
   httpRefreshToken,
} from './auth.controllers';
import { httpStellarChallenge } from './stellar-challenge.controller';
import { validateBody } from '../../middlewares/validate-body.middleware';
import { authRateLimit } from '../../middlewares/auth-rate-limit.middleware';
import { CreateUserWithPasswordSchema } from './auth.schemas';
import passkeyRouter from './passkey.routes';

const authRouter = Router();

authRouter.post(
   '/challenge',
   authRateLimit({ scope: 'challenge' }),
   httpStellarChallenge
);
authRouter.post('/login', authRateLimit({ scope: 'login' }), httpLogin);
authRouter.post(
   '/register',
   authRateLimit({ scope: 'register' }),
   validateBody(CreateUserWithPasswordSchema),
   httpRegisterUserWithPassword
);
authRouter.post(
   '/refresh',
   authRateLimit({ scope: 'refresh' }),
   httpRefreshToken
);

// Cover /auth/passkey/* with the same dedicated limiter so any passkey
// routes added under this prefix inherit the stricter limits.
authRouter.use('/passkey', authRateLimit({ scope: 'passkey' }), passkeyRouter);

export default authRouter;
