import express from 'express';
import request from 'supertest';
import jwt from 'jsonwebtoken';
import { envConfig } from '../../config';

jest.mock('./health.controllers', () => ({
   simpleHealthCheck: (_req: any, res: any) =>
      res.status(200).json({ status: 'ok' }),
   readinessCheck: (_req: any, res: any) =>
      res.status(200).json({ ready: true }),
   indexerHeartbeatCheck: (_req: any, res: any) =>
      res.status(200).json({ success: true, data: { status: 'unknown' } }),
   healthCheck: (_req: any, res: any) =>
      res.status(200).json({ success: true, message: 'detailed' }),
   recordIndexerHeartbeat: (_req: any, res: any) =>
      res.status(200).json({ success: true, data: { recorded: true } }),
}));

import healthRouter from './health.routes';

describe('health route auth boundaries', () => {
   const app = express();
   app.use(express.json());
   app.use('/api/v1/health', healthRouter);

   const originalInternalKey = (envConfig as any).INTERNAL_SERVICE_KEY;

   afterEach(() => {
      (envConfig as any).INTERNAL_SERVICE_KEY = originalInternalKey;
   });

   it('keeps /health public', async () => {
      const res = await request(app).get('/api/v1/health');
      expect(res.status).toBe(200);
   });

   it('keeps /health/ready public', async () => {
      const res = await request(app).get('/api/v1/health/ready');
      expect(res.status).toBe(200);
   });

   it('keeps /health/indexer public', async () => {
      const res = await request(app).get('/api/v1/health/indexer');
      expect(res.status).toBe(200);
   });

   it('rejects anonymous heartbeat writes', async () => {
      const res = await request(app).post('/api/v1/health/indexer/heartbeat');
      expect(res.status).toBe(401);
   });

   it('rejects heartbeat writes with invalid internal service key', async () => {
      (envConfig as any).INTERNAL_SERVICE_KEY = 'test-internal-key';
      const res = await request(app)
         .post('/api/v1/health/indexer/heartbeat')
         .set('x-internal-service-key', 'wrong-key');
      expect(res.status).toBe(401);
   });

   it('accepts heartbeat writes with internal service key', async () => {
      (envConfig as any).INTERNAL_SERVICE_KEY = 'test-internal-key';
      const res = await request(app)
         .post('/api/v1/health/indexer/heartbeat')
         .set('x-internal-service-key', 'test-internal-key');
      expect(res.status).toBe(200);
   });

   it('rejects anonymous detailed health requests', async () => {
      const res = await request(app).get('/api/v1/health/detailed');
      expect(res.status).toBe(401);
   });

   it('accepts detailed health requests from admin', async () => {
      const token = jwt.sign(
         { sub: 'admin-1', role: 'admin' },
         envConfig.JWT_SECRET
      );
      const res = await request(app)
         .get('/api/v1/health/detailed')
         .set('Authorization', `Bearer ${token}`);
      expect(res.status).toBe(200);
   });

   it('accepts detailed health requests with internal service key', async () => {
      (envConfig as any).INTERNAL_SERVICE_KEY = 'test-internal-key';
      const res = await request(app)
         .get('/api/v1/health/detailed')
         .set('x-internal-service-key', 'test-internal-key');
      expect(res.status).toBe(200);
   });
});
