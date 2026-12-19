import express from 'express';
import request from 'supertest';
import keysRouter from './keys.routes';
import { signWalletAccessToken } from '../../utils/jwt.utils';

const app = express();
app.use(express.json());
app.use('/api/v1/keys', keysRouter);

const KEY_ID = 'key-1';
const WALLET = `G${'A'.repeat(55)}`;

describe('POST /api/v1/keys/:keyId/burn', () => {
   it('returns 501 because the burn contract call is not implemented', async () => {
      const token = signWalletAccessToken(WALLET);

      const res = await request(app)
         .post(`/api/v1/keys/${KEY_ID}/burn`)
         .set('Authorization', `Bearer ${token}`)
         .send({ quantity: 3 });

      // Nothing is recorded for a burn, so the endpoint reports 501 instead
      // of a success the chain never applied.
      expect(res.status).toBe(501);
      expect(res.body.error.code).toBe('NOT_IMPLEMENTED');
   });

   it('rejects an invalid quantity with 400', async () => {
      const token = signWalletAccessToken(WALLET);

      const res = await request(app)
         .post(`/api/v1/keys/${KEY_ID}/burn`)
         .set('Authorization', `Bearer ${token}`)
         .send({ quantity: 0 });

      expect(res.status).toBe(400);
   });
});
