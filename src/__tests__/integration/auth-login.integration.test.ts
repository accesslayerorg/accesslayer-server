// src/__tests__/integration/auth-login.integration.test.ts
// Password sign-in against a real Postgres (#1462):
//   - correct credentials -> 200 + a wallet-scoped access token
//   - wrong password / unknown email -> the same generic 401 envelope
//   - malformed body -> 422 VALIDATION_ERROR, credentials untouched
//
// Requires DATABASE_URL pointing at a schema created with
// `prisma db push` (see ci.yml / CONTRIBUTING.md).

import express from 'express';
import request from 'supertest';
import bcrypt from 'bcrypt';
import { prisma } from '../../utils/prisma.utils';
import { verifyWalletAccessToken } from '../../utils/jwt.utils';
import authRouter from '../../modules/auth/auth.routes';

const PASSWORD = 'correct-horse-battery-staple';
const CREATED_AT = Date.now();

const app = express();
app.use(express.json());
app.use('/api/v1/auth', authRouter);

const emailFor = (label: string) => `${label}-${CREATED_AT}@login-test.example`;

/** Any unique 56-character address; login only echoes it into the token. */
const walletAddressFor = (label: string) =>
   ('G' + `${label}${CREATED_AT}`.toUpperCase() + 'A'.repeat(56))
      .slice(0, 56)
      .replace(/[^A-Z0-9]/g, 'A');

const emailWithWallet = emailFor('wallet');
const emailWithoutWallet = emailFor('no-wallet');
const emailUppercase = emailFor('uppercase');
const emailWrongPassword = emailFor('wrong-password');

let passwordHash: string;
let wallet: { address: string; userId: string } | null = null;

describe('POST /api/v1/auth/login (password)', () => {
   beforeAll(async () => {
      passwordHash = await bcrypt.hash(PASSWORD, 12);

      // Clear anything a previous aborted run left behind.
      await prisma.stellarWallet.deleteMany({
         where: { address: walletAddressFor('wallet') },
      });

      const withWallet = await prisma.user.create({
         data: {
            email: emailWithWallet,
            passwordHash,
            firstName: 'Wallet',
            lastName: 'Owner',
            stellarWallet: {
               create: {
                  address: walletAddressFor('wallet'),
               },
            },
         },
         select: { id: true, stellarWallet: { select: { address: true } } },
      });

      wallet = withWallet.stellarWallet
         ? { address: withWallet.stellarWallet.address, userId: withWallet.id }
         : null;

      await prisma.user.createMany({
         data: [
            {
               email: emailWithoutWallet,
               passwordHash,
               firstName: 'No',
               lastName: 'Wallet',
            },
            {
               email: emailWrongPassword,
               passwordHash,
               firstName: 'Wrong',
               lastName: 'Password',
            },
            {
               // Stored already lower-cased; the request sends mixed case.
               email: emailUppercase.toLowerCase(),
               passwordHash,
               firstName: 'Mixed',
               lastName: 'Case',
            },
         ],
      });
   });

   afterAll(async () => {
      const emails = [
         emailWithWallet,
         emailWithoutWallet,
         emailWrongPassword,
         emailUppercase.toLowerCase(),
      ];
      // The linked StellarWallet row must go first (FK to User).
      await prisma.stellarWallet.deleteMany({
         where: { user: { email: { in: emails } } },
      });
      await prisma.user.deleteMany({ where: { email: { in: emails } } });
   });

   it('issues an access token for correct credentials', async () => {
      const response = await request(app)
         .post('/api/v1/auth/login')
         .send({ email: emailWithWallet, password: PASSWORD });

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
      expect(response.body.data.user).toEqual({
         id: wallet?.userId,
         email: emailWithWallet,
         firstName: 'Wallet',
         lastName: 'Owner',
         emailVerified: false,
      });
      // The stored hash must never be echoed back.
      expect(JSON.stringify(response.body)).not.toContain(passwordHash);

      const token = response.body.data.tokens.accessToken;
      expect(typeof token).toBe('string');
      expect(response.body.data.tokens.expiresIn).toBeGreaterThan(0);

      const payload = verifyWalletAccessToken(token);
      expect(payload.sub).toBe(wallet?.userId);
      expect(payload.wallet).toBe(wallet?.address);
   });

   it('issues a token bound to the user id when no wallet is linked', async () => {
      const response = await request(app)
         .post('/api/v1/auth/login')
         .send({ email: emailWithoutWallet, password: PASSWORD });

      expect(response.status).toBe(200);
      const payload = verifyWalletAccessToken(
         response.body.data.tokens.accessToken
      );
      expect(payload.wallet).toBe(payload.sub);
      expect(payload.emailVerified ?? false).toBe(false);
   });

   it('resolves a mixed-case email', async () => {
      const response = await request(app)
         .post('/api/v1/auth/login')
         .send({ email: emailUppercase.toUpperCase(), password: PASSWORD });

      expect(response.status).toBe(200);
      expect(response.body.data.user.email).toBe(emailUppercase.toLowerCase());
   });

   it('returns one generic 401 for a wrong password', async () => {
      const response = await request(app)
         .post('/api/v1/auth/login')
         .send({ email: emailWrongPassword, password: 'not-the-password' });

      expect(response.status).toBe(401);
      expect(response.body).toEqual({
         success: false,
         error: {
            code: 'UNAUTHORIZED',
            message: 'Invalid email or password',
         },
      });
      expect(response.body.data).toBeUndefined();
   });

   it('returns the same 401 for an unknown email', async () => {
      const unknownEmail = emailFor('unknown');
      const response = await request(app)
         .post('/api/v1/auth/login')
         .send({ email: unknownEmail, password: PASSWORD });

      expect(response.status).toBe(401);
      expect(response.body).toEqual({
         success: false,
         error: {
            code: 'UNAUTHORIZED',
            message: 'Invalid email or password',
         },
      });
   });

   it.each([
      ['a missing password', { email: emailWithWallet }],
      ['an empty password', { email: emailWithWallet, password: '' }],
      ['a missing email', { password: PASSWORD }],
      ['a malformed email', { email: 'not-an-email', password: PASSWORD }],
      ['a non-object body', { email: 42, password: PASSWORD }],
   ])('returns 422 for %s', async (_label, body) => {
      const response = await request(app)
         .post('/api/v1/auth/login')
         .send(body);

      expect(response.status).toBe(422);
      expect(response.body.success).toBe(false);
      expect(response.body.error.code).toBe('VALIDATION_ERROR');
      expect(Array.isArray(response.body.error.details)).toBe(true);
      expect(response.body.error.details.length).toBeGreaterThan(0);
   });

   it('strips unknown body fields instead of rejecting them', async () => {
      const response = await request(app)
         .post('/api/v1/auth/login')
         .send({
            email: emailWithWallet,
            password: PASSWORD,
            isAdmin: true,
         });

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
   });
});
