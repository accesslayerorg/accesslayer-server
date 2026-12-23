// src/utils/jwt.utils.ts
// JWT issuing and verification for wallet-scoped access tokens.
//
// Access tokens carry the caller's Stellar wallet address in the `wallet`
// claim plus the standard `sub`/`iat`/`exp`/`iss` claims. Route guards verify
// the token and compare `req.user.wallet` against path parameters to enforce
// ownership (e.g. GET /users/:wallet/holdings).

import jwt, { JwtPayload, SignOptions } from 'jsonwebtoken';
import { envConfig } from '../config';

export interface WalletAccessTokenPayload extends JwtPayload {
   sub: string;
   wallet: string;
}

/** The single signing algorithm accepted for access tokens (HS256). */
export const JWT_ALGORITHM = 'HS256' as const;

/**
 * Shared verification options. Every JWT verification in the server pins the
 * algorithm (preventing `alg: none` / algorithm-confusion attacks) and requires
 * the issuer and audience claims in addition to expiry.
 */
export function getJwtVerifyOptions(
   overrides: { ignoreExpiration?: boolean } = {}
): jwt.VerifyOptions {
   return {
      algorithms: [JWT_ALGORITHM],
      issuer: envConfig.JWT_ISSUER,
      audience: envConfig.JWT_AUDIENCE,
      ...overrides,
   };
}

export type JwtVerifyErrorKind =
   | 'missing_token'
   | 'expired_token'
   | 'invalid_signature'
   | 'invalid_payload';

/**
 * Error thrown when a token is missing, malformed, expired, or invalid.
 * `kind` lets the auth middleware emit the same structured rejection logs as
 * the retired jwt.middleware implementation (#767, #1402).
 */
export class JwtVerifyError extends Error {
   constructor(
      message: string,
      public readonly kind: JwtVerifyErrorKind = 'invalid_signature',
      public readonly expiredAt?: Date
   ) {
      super(message);
      this.name = 'JwtVerifyError';
   }
}

/**
 * Sign an access token bound to a Stellar wallet address.
 *
 * @param wallet - Stellar wallet address embedded as the `wallet` claim.
 * @param subject - Optional subject (defaults to the wallet address).
 * @param expiresInSeconds - Override TTL; defaults to config.
 */
export function signWalletAccessToken(
   wallet: string,
   subject?: string,
   expiresInSeconds: number = envConfig.JWT_ACCESS_TOKEN_TTL_SECONDS
): string {
   const options: SignOptions = {
      algorithm: JWT_ALGORITHM,
      expiresIn: expiresInSeconds,
      issuer: envConfig.JWT_ISSUER,
      audience: envConfig.JWT_AUDIENCE,
   };

   return jwt.sign({ wallet }, envConfig.JWT_SECRET, {
      ...options,
      subject: subject ?? wallet,
   });
}

/**
 * Verify a bearer token and return its decoded payload.
 *
 * @throws {JwtVerifyError} when the token is missing/malformed/expired or
 *         fails signature or issuer validation.
 */
export function verifyWalletAccessToken(
   token: string
): WalletAccessTokenPayload {
   if (!token || typeof token !== 'string') {
      throw new JwtVerifyError('Missing bearer token', 'missing_token');
   }

   let decoded: JwtPayload | string;
   try {
      decoded = jwt.verify(token, envConfig.JWT_SECRET, getJwtVerifyOptions());
   } catch (error) {
      if (error instanceof jwt.TokenExpiredError) {
         throw new JwtVerifyError(
            'Access token has expired',
            'expired_token',
            error.expiredAt
         );
      }
      throw new JwtVerifyError('Invalid access token', 'invalid_signature');
   }

   if (typeof decoded !== 'object' || decoded === null) {
      throw new JwtVerifyError(
         'Invalid access token payload',
         'invalid_payload'
      );
   }
   if (typeof decoded.wallet !== 'string' || !decoded.wallet) {
      throw new JwtVerifyError(
         'Access token payload missing wallet claim',
         'invalid_payload'
      );
   }
   if (typeof decoded.sub !== 'string' || !decoded.sub) {
      throw new JwtVerifyError(
         'Access token payload missing subject claim',
         'invalid_payload'
      );
   }

   return decoded as WalletAccessTokenPayload;
}

/**
 * Extract the bearer token from an `Authorization` header value
 * (`Bearer <token>`). Returns undefined when absent or malformed.
 */
export function extractBearerToken(authHeader: unknown): string | undefined {
   if (typeof authHeader !== 'string') return undefined;
   const [scheme, token] = authHeader.split(' ');
   if (!token || scheme?.toLowerCase() !== 'bearer') return undefined;
   return token.trim() || undefined;
}

export function decodeJwt(token: string): any {
   return jwt.decode(token);
}

export function signJwt(
   payload: { sub?: string; wallet?: string } | string,
   expiresInSeconds: number = envConfig.JWT_ACCESS_TOKEN_TTL_SECONDS
): string {
   if (typeof payload === 'string') {
      return signWalletAccessToken(payload, undefined, expiresInSeconds);
   }
   const wallet = payload.wallet || payload.sub || '';
   return signWalletAccessToken(wallet, payload.sub, expiresInSeconds);
}

export const JwtError = JwtVerifyError;
