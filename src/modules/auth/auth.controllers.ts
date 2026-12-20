import {
   CreateUserWithPasswordType,
   LoginWithPasswordType,
} from './auth.schemas';
import { AsyncController } from '../../types/auth.types';
import {
   checkUserEmailExists,
   createNewUserWithPassword,
   findUserByEmailForPasswordLogin,
} from './auth.utils';
import { SendMailAsync } from '../../utils/mail.utils';
import { HTTP_STATUS, logger } from '../../utils/logger.utils';
import bcrypt from 'bcrypt';
import { envConfig } from '../../config';
import { signWalletAccessToken } from '../../utils/jwt.utils';
import { refreshAccessToken } from './token-refresh.utils';
import { buildErrorResponse, ErrorCode } from '../../utils/api-response.utils';

/**
 * Password sign-in errors are deliberately indistinguishable: an unknown email
 * and a wrong password both return the same generic 401 so the endpoint cannot
 * be used to enumerate accounts.
 */
const INVALID_CREDENTIALS_MESSAGE = 'Invalid email or password';

/**
 * A real bcrypt hash (cost 12) of a value no user can have. Comparing against
 * it for an unknown email keeps the work per request identical to a known
 * email with a wrong password, so timing does not disclose account existence.
 */
const DUMMY_PASSWORD_HASH =
   '$2b$12$ImsrFJoKEksqdt3MsrG1qOJX2Y7hpGhZILYSD/QO0Bj4eDUZPuzLW';

/**
 * Issues the same wallet-scoped access token shape the other sign-in flows
 * (Stellar challenge, passkey) return: `wallet` claim = the caller's Stellar
 * wallet address when one is linked, `sub` = the user id. Accounts without a
 * linked wallet fall back to the user id as the wallet claim, exactly like
 * `signJwt({ sub })` does elsewhere.
 */
function issueAccessToken(walletAddress: string | undefined, userId: string) {
   return signWalletAccessToken(walletAddress ?? userId, userId);
}

export const httpRegisterUserWithPassword: AsyncController = async (
   req,
   res,
   next
) => {
   try {
      // Body is already validated and stripped of unknown fields by the
      // validateBody(CreateUserWithPasswordSchema) middleware on this route.
      const validatedUserDetails = req.body as CreateUserWithPasswordType;

      const emailExists = await checkUserEmailExists(
         validatedUserDetails.email
      );

      if (emailExists) {
         SendMailAsync({
            to: validatedUserDetails.email,
            subject: 'Someone tried to sign up with your email',
            text: 'If this was you, log in here. Otherwise, ignore this.',
         });
         return res.status(HTTP_STATUS.CREATED).json({
            success: false,
            message: 'Check your email to continue',
         });
      }
      const passwordHash = await bcrypt.hash(validatedUserDetails.password, 12);

      const { passwordHash: _passwordHash, ...newUser } =
         await createNewUserWithPassword({
            ...validatedUserDetails,
            passwordHash,
         });

      return res.status(HTTP_STATUS.CREATED).json({
         success: true,
         message: 'Login Successful',
         data: {
            user: newUser,
            tokens: {
               // Registration does not create a Stellar wallet; the token is
               // bound to the user id until a wallet is linked.
               accessToken: issueAccessToken(undefined, newUser.id),
            },
         },
      });
   } catch (error) {
      logger.error(
         { error, requestId: req.requestId },
         'Failed to register user'
      );
      next(error);
   }
};

/**
 * POST /auth/login
 *
 * Body is validated by `validateBody(LoginWithPasswordSchema)`: a malformed
 * body is a 422 VALIDATION_ERROR, never a 401. Credentials are checked against
 * the stored bcrypt hash; anything that does not match returns the same
 * generic 401 UNAUTHORIZED envelope.
 */
export const httpLogin: AsyncController = async (req, res, next) => {
   try {
      const { email, password } = req.body as LoginWithPasswordType;

      const user = await findUserByEmailForPasswordLogin(email);

      const passwordMatches = await bcrypt.compare(
         password,
         user?.passwordHash ?? DUMMY_PASSWORD_HASH
      );

      if (!user || !passwordMatches) {
         return res
            .status(HTTP_STATUS.UNAUTHORIZED)
            .json(
               buildErrorResponse(
                  ErrorCode.UNAUTHORIZED,
                  INVALID_CREDENTIALS_MESSAGE
               )
            );
      }

      const accessToken = issueAccessToken(
         user.stellarWallet?.address,
         user.id
      );

      logger.info(
         { userId: user.id, requestId: req.requestId },
         'Password login succeeded'
      );

      return res.status(HTTP_STATUS.OK).json({
         success: true,
         message: 'Login Successful',
         data: {
            user: {
               id: user.id,
               email: user.email,
               firstName: user.firstName,
               lastName: user.lastName,
               emailVerified: user.emailVerified,
            },
            tokens: {
               accessToken,
               expiresIn: envConfig.JWT_ACCESS_TOKEN_TTL_SECONDS,
            },
         },
      });
   } catch (error) {
      logger.error({ error, requestId: req.requestId }, 'Login failed');
      next(error);
   }
};

export const httpRefreshToken: AsyncController = async (req, res, next) => {
   try {
      const authHeader = req.headers.authorization;
      const token =
         (authHeader && authHeader.startsWith('Bearer ')
            ? authHeader.slice('Bearer '.length)
            : undefined) ?? req.body?.token;

      if (!token) {
         return res
            .status(HTTP_STATUS.UNAUTHORIZED)
            .json(
               buildErrorResponse(ErrorCode.JWT_ERROR, 'No token provided', [
                  { message: 'invalid_token' },
               ])
            );
      }

      const result = refreshAccessToken(token);

      if (!result.success) {
         return res
            .status(result.status)
            .json(
               buildErrorResponse(
                  ErrorCode.JWT_ERROR,
                  'Token could not be refreshed',
                  [{ message: result.code }]
               )
            );
      }

      return res.status(HTTP_STATUS.OK).json({
         success: true,
         message: 'Token refreshed',
         data: {
            accessToken: result.token,
         },
      });
   } catch (error) {
      logger.error(
         { error, requestId: req.requestId },
         'Failed to refresh token'
      );
      next(error);
   }
};
