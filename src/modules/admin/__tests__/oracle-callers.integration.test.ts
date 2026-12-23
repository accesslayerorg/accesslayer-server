import request from 'supertest';
import express from 'express';
import jwt from 'jsonwebtoken';
import adminRouter from '../admin.routes';
import { prisma } from '../../../utils/prisma.utils';
import { errorHandler } from '../../../middlewares/error.middleware';

const app = express();
app.use(express.json());
app.use('/admin', adminRouter);
app.use(errorHandler);

const ADMIN_WALLET = `G${'A'.repeat(55)}`;
const CALLER_ADDRESS = `G${'C'.repeat(55)}`;

describe('Oracle approved callers (#873)', () => {
   let adminToken: string;

   beforeAll(() => {
      const secret =
         process.env.JWT_SECRET ||
         'accesslayer_default_development_jwt_secret_key_32_bytes';
      adminToken = jwt.sign({ sub: ADMIN_WALLET, role: 'admin' }, secret, {
         algorithm: 'HS256',
         issuer: process.env.JWT_ISSUER || 'accesslayer-server',
         audience: process.env.JWT_AUDIENCE || 'accesslayer-server',
      });
   });

   beforeEach(() => {
      jest.restoreAllMocks();
   });

   it('records a new caller as pending', async () => {
      jest.spyOn(prisma.oracleCaller, 'findUnique').mockResolvedValue(null);
      jest.spyOn(prisma.oracleCaller, 'create').mockResolvedValue({
         address: CALLER_ADDRESS,
         addedBy: ADMIN_WALLET,
         status: 'pending',
         createdAt: new Date(),
      } as any);

      const res = await request(app)
         .post('/admin/oracle/callers')
         .set('Authorization', `Bearer ${adminToken}`)
         .send({ address: CALLER_ADDRESS });

      // The add_approved_caller call is not submitted yet, so the approval is
      // recorded as pending rather than reported as an on-chain success.
      expect(res.status).toBe(202);
      expect(res.body.data.address).toBe(CALLER_ADDRESS);
      expect(res.body.data.status).toBe('pending');
   });

   it('rejects an invalid contract address with 422', async () => {
      const res = await request(app)
         .post('/admin/oracle/callers')
         .set('Authorization', `Bearer ${adminToken}`)
         .send({ address: 'not-an-address' });

      expect(res.status).toBe(422);
   });

   it('marks a caller removing instead of deleting it', async () => {
      jest.spyOn(prisma.oracleCaller, 'findUnique').mockResolvedValue({
         address: CALLER_ADDRESS,
      } as any);
      const update = jest
         .spyOn(prisma.oracleCaller, 'update')
         .mockResolvedValue({} as any);

      const res = await request(app)
         .delete(`/admin/oracle/callers/${CALLER_ADDRESS}`)
         .set('Authorization', `Bearer ${adminToken}`);

      expect(res.status).toBe(202);
      expect(res.body.data.status).toBe('removing');
      expect(update).toHaveBeenCalledWith({
         where: { address: CALLER_ADDRESS },
         data: { status: 'removing' },
      });
   });

   it('returns 404 when revoking an unknown caller', async () => {
      jest.spyOn(prisma.oracleCaller, 'findUnique').mockResolvedValue(null);

      const res = await request(app)
         .delete(`/admin/oracle/callers/${CALLER_ADDRESS}`)
         .set('Authorization', `Bearer ${adminToken}`);

      expect(res.status).toBe(404);
   });
});
