import express from 'express';
import request from 'supertest';
import { Keypair } from '@stellar/stellar-base';
import contentAccessRouter from './content-access.routes';
import { getContentAccess } from './content-access.service';

jest.mock('./content-access.service', () => ({
   getContentAccess: jest.fn(),
}));

const mockGetContentAccess = getContentAccess as jest.Mock;
const VALID_WALLET = Keypair.random().publicKey();

function buildApp() {
   const app = express();
   app.use('/keys', contentAccessRouter);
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

describe('content-access HTTP routes', () => {
   const app = buildApp();

   beforeEach(() => {
      jest.clearAllMocks();
   });

   it('returns 200 with cache headers when wallet is allowed', async () => {
      mockGetContentAccess.mockResolvedValueOnce({
         is_allowed: true,
         gate_type: 'THRESHOLD',
         requirement: { min_keys: 2 },
      });

      const res = await request(app).get(
         `/keys/key-123/content-access/${VALID_WALLET}`
      );

      expect(res.status).toBe(200);
      expect(res.headers['cache-control']).toContain('public');
      expect(res.headers['cache-control']).toContain('max-age=30');
      expect(res.body).toEqual({
         success: true,
         data: {
            is_allowed: true,
            gate_type: 'THRESHOLD',
            requirement: { min_keys: 2 },
         },
      });
      expect(mockGetContentAccess).toHaveBeenCalledWith(
         'key-123',
         VALID_WALLET
      );
   });

   it('returns denied decision without leaking any protected content fields', async () => {
      mockGetContentAccess.mockResolvedValueOnce({
         is_allowed: false,
         gate_type: 'THRESHOLD',
         requirement: { min_keys: 5 },
      });

      const res = await request(app)
         .get(`/keys/key-123/content-access/${VALID_WALLET}`)
         .set('Authorization', 'Bearer invalid.expired.jwt');

      expect(res.status).toBe(200);
      expect(res.body.data).toEqual({
         is_allowed: false,
         gate_type: 'THRESHOLD',
         requirement: { min_keys: 5 },
      });
      expect(Object.keys(res.body.data).sort()).toEqual([
         'gate_type',
         'is_allowed',
         'requirement',
      ]);
   });

   it('rejects malformed or non-G wallet addresses with 400', async () => {
      for (const badWallet of ['not-a-wallet', 'CABC123', 'GSHORT']) {
         const res = await request(app).get(
            `/keys/key-123/content-access/${badWallet}`
         );
         expect(res.status).toBe(400);
         expect(res.body.success).toBe(false);
      }
      expect(mockGetContentAccess).not.toHaveBeenCalled();
   });

   it('rejects non-GET methods with 405 and Allow: GET', async () => {
      for (const method of ['post', 'put', 'delete'] as const) {
         const res = await request(app)[method](
            `/keys/key-123/content-access/${VALID_WALLET}`
         );
         expect(res.status).toBe(405);
         expect(res.headers.allow).toBe('GET');
      }
   });

   it('returns 500 without leaking protected content when dependency throws', async () => {
      mockGetContentAccess.mockRejectedValueOnce(new Error('db failure'));

      const res = await request(app).get(
         `/keys/key-123/content-access/${VALID_WALLET}`
      );

      expect(res.status).toBe(500);
      expect(res.body).toEqual({ success: false, error: 'Internal error' });
   });
});
