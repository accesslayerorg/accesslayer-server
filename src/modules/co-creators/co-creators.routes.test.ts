import express from 'express';
import request from 'supertest';
import { Keypair } from '@stellar/stellar-base';
import coCreatorsRouter from './co-creators.routes';
import {
   getCoCreatorDetail,
   listActiveCoCreators,
} from './co-creators.service';

jest.mock('./co-creators.service', () => ({
   listActiveCoCreators: jest.fn(),
   getCoCreatorDetail: jest.fn(),
}));

const mockList = listActiveCoCreators as jest.Mock;
const mockDetail = getCoCreatorDetail as jest.Mock;
const WALLET = Keypair.random().publicKey();

function buildApp() {
   const app = express();
   app.use('/keys', coCreatorsRouter);
   app.use(
      (
         _err: Error,
         _req: express.Request,
         res: express.Response,
         _next: express.NextFunction
      ) => {
         res.status(500).json({ success: false, error: 'Internal error' });
      }
   );
   return app;
}

describe('co-creators HTTP routes', () => {
   const app = buildApp();

   beforeEach(() => {
      jest.clearAllMocks();
   });

   it('GET /keys/:key_id/co-creators returns active roster with cache headers', async () => {
      mockList.mockResolvedValueOnce({
         key_id: 'key-1',
         co_creators: [
            {
               wallet: WALLET,
               role: 'producer',
               added_at: '2026-01-01T00:00:00.000Z',
               share_bps: 3000,
            },
         ],
      });

      const res = await request(app).get('/keys/key-1/co-creators');

      expect(res.status).toBe(200);
      expect(res.headers['cache-control']).toContain('public');
      expect(res.headers['cache-control']).toContain('max-age=60');
      expect(res.body.data.co_creators).toHaveLength(1);
   });

   it('GET /keys/:key_id/co-creators/:wallet returns detail for known wallet', async () => {
      mockDetail.mockResolvedValueOnce({
         key_id: 'key-1',
         wallet: WALLET,
         role: 'producer',
         active: true,
         added_at: '2026-01-01T00:00:00.000Z',
         removed_at: null,
         share_bps: 3000,
      });

      const res = await request(app).get(`/keys/key-1/co-creators/${WALLET}`);

      expect(res.status).toBe(200);
      expect(res.body.data.share_bps).toBe(3000);
      expect(mockDetail).toHaveBeenCalledWith('key-1', WALLET);
   });

   it('GET /keys/:key_id/co-creators/:wallet returns 404 for unknown co-creator', async () => {
      mockDetail.mockResolvedValueOnce(null);

      const res = await request(app).get(`/keys/key-1/co-creators/${WALLET}`);

      expect(res.status).toBe(404);
      expect(res.body.success).toBe(false);
   });

   it('GET /keys/:key_id/co-creators/:wallet returns 400 for invalid wallet address', async () => {
      const res = await request(app).get('/keys/key-1/co-creators/bad-wallet');

      expect(res.status).toBe(400);
      expect(res.body.success).toBe(false);
      expect(mockDetail).not.toHaveBeenCalled();
   });

   it('rejects non-GET methods on /co-creators with 405 and Allow: GET', async () => {
      for (const method of ['post', 'put', 'delete'] as const) {
         const res = await request(app)[method]('/keys/key-1/co-creators');
         expect(res.status).toBe(405);
         expect(res.headers.allow).toBe('GET');
      }
   });

   it('returns 500 when service dependency fails', async () => {
      mockList.mockRejectedValueOnce(new Error('db down'));

      const res = await request(app).get('/keys/key-1/co-creators');
      expect(res.status).toBe(500);
   });
});
