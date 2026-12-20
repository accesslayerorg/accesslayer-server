import request from 'supertest';
import express from 'express';
import { signWalletAccessToken } from '../../utils/jwt.utils';
import { prisma } from '../../utils/prisma.utils';

jest.mock('../../utils/prisma.utils', () => ({
   prisma: {
      creatorProfile: { findFirst: jest.fn() },
      registeredKey: { findFirst: jest.fn() },
      stellarWallet: { findUnique: jest.fn() },
      whitelist: { findFirst: jest.fn(), createMany: jest.fn() },
      keyWhitelistApplication: {
         findUnique: jest.fn(),
         findMany: jest.fn(),
         count: jest.fn(),
         create: jest.fn(),
         update: jest.fn(),
      },
      $transaction: jest.fn(),
   },
}));
import { errorHandler } from '../../middlewares/error.middleware';
import whitelistRouter from './whitelist.routes';

const app = express();
app.use(express.json());
app.use('/keys', whitelistRouter);
app.use(errorHandler);

const CREATOR_WALLET = 'G' + 'A'.repeat(55);
const OTHER_WALLET = 'G' + 'B'.repeat(55);
const APPLICANT = 'G' + 'C'.repeat(55);
const KEY_ID = 'key-1';

type App = {
   id: string;
   creatorId: string;
   wallet: string;
   message: string | null;
   status: string;
   reason: string | null;
   reviewedBy: string | null;
   reviewedAt: Date | null;
   createdAt: Date;
};

describe('Whitelist applications', () => {
   const auth = (w: string) => ({
      Authorization: `Bearer ${signWalletAccessToken(w)}`,
   });
   let apps: App[];
   let whitelist: Array<{ address: string; creatorId: string }>;

   beforeEach(() => {
      jest.resetAllMocks();
      apps = [];
      whitelist = [];
      const p = prisma as any;

      p.creatorProfile.findFirst.mockImplementation((args: any) =>
         Promise.resolve(
            args.where.OR.some((c: any) => c.id === KEY_ID || c.handle === KEY_ID)
               ? { id: KEY_ID, userId: 'u1' }
               : null
         )
      );
      p.registeredKey.findFirst.mockResolvedValue(null);
      p.stellarWallet.findUnique.mockImplementation((args: any) =>
         Promise.resolve(
            args.where.address === CREATOR_WALLET
               ? { userId: 'u1' }
               : args.where.address === OTHER_WALLET
                 ? { userId: 'u2' }
                 : null
         )
      );
      p.whitelist.findFirst.mockImplementation((args: any) =>
         Promise.resolve(
            whitelist.find(
               w =>
                  w.creatorId === args.where.creatorId &&
                  w.address === args.where.address
            )
               ? { id: 'w' }
               : null
         )
      );
      p.whitelist.createMany.mockImplementation((args: any) => {
         for (const d of args.data) {
            if (!whitelist.some(w => w.address === d.address && w.creatorId === d.creatorId)) {
               whitelist.push(d);
            }
         }
         return Promise.resolve({ count: args.data.length });
      });
      const find = (k: any) =>
         apps.find(a => a.creatorId === k.creatorId && a.wallet === k.wallet);
      p.keyWhitelistApplication.findUnique.mockImplementation((args: any) =>
         Promise.resolve(find(args.where.creatorId_wallet) ?? null)
      );
      p.keyWhitelistApplication.create.mockImplementation((args: any) => {
         const row: App = {
            id: `app-${apps.length + 1}`,
            message: null,
            status: 'pending',
            reason: null,
            reviewedBy: null,
            reviewedAt: null,
            createdAt: new Date(2026, 0, apps.length + 1),
            ...args.data,
         };
         apps.push(row);
         return Promise.resolve(row);
      });
      p.keyWhitelistApplication.update.mockImplementation((args: any) => {
         const row = find(args.where.creatorId_wallet)!;
         Object.assign(row, args.data);
         return Promise.resolve(row);
      });
      p.keyWhitelistApplication.findMany.mockImplementation((args: any) => {
         const rows = apps
            .filter(a => a.creatorId === args.where.creatorId && a.status === args.where.status)
            .sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime());
         return Promise.resolve(rows.slice(args.skip, args.skip + args.take));
      });
      p.keyWhitelistApplication.count.mockImplementation((args: any) =>
         Promise.resolve(
            apps.filter(a => a.creatorId === args.where.creatorId && a.status === args.where.status)
               .length
         )
      );
      p.$transaction.mockImplementation((ops: Promise<unknown>[]) => Promise.all(ops));
   });

   const apply = (wallet = APPLICANT, body: object = { message: 'let me in' }) =>
      request(app).post(`/keys/${KEY_ID}/whitelist/apply`).set(auth(wallet)).send(body);

   it('stores the wallet and message on submission', async () => {
      const res = await apply();
      expect(res.status).toBe(201);
      expect(res.body.data).toMatchObject({
         wallet: APPLICANT,
         message: 'let me in',
         status: 'pending',
         alreadyApplied: false,
      });
      expect(apps).toHaveLength(1);
   });

   it('requires auth and a matching wallet', async () => {
      expect(
         (await request(app).post(`/keys/${KEY_ID}/whitelist/apply`).send({})).status
      ).toBe(401);
      expect((await apply(APPLICANT, { wallet: OTHER_WALLET })).status).toBe(403);
      expect((await apply(APPLICANT, { wallet: 'nope' })).status).toBe(400);
      expect((await apply(APPLICANT, { message: 'x'.repeat(501) })).status).toBe(400);
   });

   it('returns 404 for unknown keys and 409 for already-whitelisted wallets', async () => {
      const missing = await request(app)
         .post('/keys/nope/whitelist/apply')
         .set(auth(APPLICANT))
         .send({});
      expect(missing.status).toBe(404);

      whitelist.push({ address: APPLICANT, creatorId: KEY_ID });
      expect((await apply()).status).toBe(409);
   });

   it('returns the existing application on duplicate submission', async () => {
      await apply();
      const again = await apply(APPLICANT, { message: 'different' });
      expect(again.status).toBe(200);
      expect(again.body.data).toMatchObject({
         message: 'let me in',
         status: 'pending',
         alreadyApplied: true,
      });
      expect(apps).toHaveLength(1);
   });

   it('restricts the pending list to the key creator and paginates', async () => {
      for (let i = 0; i < 3; i++) {
         await apply('G' + String.fromCharCode(68 + i).repeat(55));
      }
      apps[0].status = 'rejected';

      expect(
         (await request(app).get(`/keys/${KEY_ID}/whitelist/applications`)).status
      ).toBe(401);
      expect(
         (
            await request(app)
               .get(`/keys/${KEY_ID}/whitelist/applications`)
               .set(auth(OTHER_WALLET))
         ).status
      ).toBe(403);

      const page1 = await request(app)
         .get(`/keys/${KEY_ID}/whitelist/applications?page=1&pageSize=1`)
         .set(auth(CREATOR_WALLET));
      expect(page1.status).toBe(200);
      expect(page1.body.data).toHaveLength(1);
      expect(page1.body.data[0].wallet).toBe(apps[1].wallet);
      expect(page1.body.meta).toMatchObject({
         page: 1,
         limit: 1,
         totalCount: 2,
         totalPages: 2,
         hasNextPage: true,
      });

      const bad = await request(app)
         .get(`/keys/${KEY_ID}/whitelist/applications?pageSize=0`)
         .set(auth(CREATOR_WALLET));
      expect(bad.status).toBe(400);
   });

   it('approve whitelists the wallet and updates status', async () => {
      await apply();
      const url = `/keys/${KEY_ID}/whitelist/applications/${APPLICANT}/approve`;

      expect((await request(app).post(url).set(auth(OTHER_WALLET))).status).toBe(403);

      const res = await request(app).post(url).set(auth(CREATOR_WALLET));
      expect(res.status).toBe(200);
      expect(res.body.data).toMatchObject({
         status: 'approved',
         reviewedBy: CREATOR_WALLET,
      });
      expect(whitelist).toEqual([{ address: APPLICANT, creatorId: KEY_ID }]);

      // idempotent
      expect((await request(app).post(url).set(auth(CREATOR_WALLET))).status).toBe(200);
      expect(whitelist).toHaveLength(1);

      // rejecting an approved application conflicts
      const rej = await request(app)
         .post(`/keys/${KEY_ID}/whitelist/applications/${APPLICANT}/reject`)
         .set(auth(CREATOR_WALLET))
         .send({});
      expect(rej.status).toBe(409);
   });

   it('reject stores the reason and does not whitelist', async () => {
      await apply();
      const url = `/keys/${KEY_ID}/whitelist/applications/${APPLICANT}/reject`;

      expect(
         (await request(app).post(url).set(auth(OTHER_WALLET)).send({})).status
      ).toBe(403);

      const res = await request(app)
         .post(url)
         .set(auth(CREATOR_WALLET))
         .send({ reason: 'not eligible' });
      expect(res.status).toBe(200);
      expect(res.body.data).toMatchObject({
         status: 'rejected',
         reason: 'not eligible',
         reviewedBy: CREATOR_WALLET,
      });
      expect(whitelist).toHaveLength(0);

      const approve = await request(app)
         .post(`/keys/${KEY_ID}/whitelist/applications/${APPLICANT}/approve`)
         .set(auth(CREATOR_WALLET));
      expect(approve.status).toBe(409);
   });

   it('returns 404 when reviewing an unknown application and 400 for a bad wallet', async () => {
      const base = `/keys/${KEY_ID}/whitelist/applications`;
      expect(
         (await request(app).post(`${base}/${APPLICANT}/approve`).set(auth(CREATOR_WALLET)))
            .status
      ).toBe(404);
      expect(
         (await request(app).post(`${base}/bad/approve`).set(auth(CREATOR_WALLET))).status
      ).toBe(400);
   });
});
