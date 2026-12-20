import type { Express } from 'express';
import supertest from 'supertest';

/**
 * Configures a deliberately tiny limit for the 'auth' group before the app
 * (and its config) is loaded, so the test can send a real oversized payload
 * and observe the actual 413 response rather than calling middleware directly.
 * Module isolation is required because config.ts parses process.env at import time.
 */
function loadAppWithAuthLimit(limit: string): Express {
   process.env.BODY_SIZE_LIMIT_AUTH = limit;
   jest.resetModules();

   let loadedApp: Express | undefined;
   jest.isolateModules(() => {
      // eslint-disable-next-line @typescript-eslint/no-var-requires
      const mod = require('../../app') as { default?: Express };
      if (!mod.default) {
         throw new Error('Expected default Express app export from ../../app');
      }
      loadedApp = mod.default;
   });

   if (!loadedApp) {
      throw new Error('Failed to load Express app with isolated modules');
   }
   return loadedApp;
}

describe('request body size limits (route-group scoped)', () => {
   const ORIGINAL_AUTH_LIMIT = process.env.BODY_SIZE_LIMIT_AUTH;

   function restoreEnv() {
      if (ORIGINAL_AUTH_LIMIT === undefined) {
         delete process.env.BODY_SIZE_LIMIT_AUTH;
      } else {
         process.env.BODY_SIZE_LIMIT_AUTH = ORIGINAL_AUTH_LIMIT;
      }
   }

   beforeEach(() => {
      restoreEnv();
   });

   afterEach(() => {
      restoreEnv();
      jest.resetModules();
   });

   it("rejects a request exceeding the auth group's configured limit with a clean 413", async () => {
      const app = loadAppWithAuthLimit('1kb');
      const oversizedPayload = { data: 'x'.repeat(5000) };

      const res = await supertest(app)
         .post('/api/v1/auth/login')
         .send(oversizedPayload);

      expect(res.status).toBe(413);
      expect(res.body).toMatchObject({
         success: false,
         code: 'BAD_REQUEST',
         message: 'Request payload too large',
      });
   });

   it("accepts a request within the auth group's configured limit (does not reject on size)", async () => {
      const app = loadAppWithAuthLimit('1kb');
      const smallPayload = { email: 'user@example.com', password: 'x' };

      const res = await supertest(app)
         .post('/api/v1/auth/login')
         .send(smallPayload);

      expect(res.status).not.toBe(413);
   });

   it("does not apply the auth group's tiny limit to unrelated routes", async () => {
      const app = loadAppWithAuthLimit('1kb');

      const healthRes = await supertest(app).get('/api/v1/health');
      expect(healthRes.status).not.toBe(413);

      const oversizedPayload = { data: 'x'.repeat(5000) };
      const nonceRes = await supertest(app)
         .post('/api/v1/nonce/consume')
         .send(oversizedPayload);
      expect(nonceRes.status).not.toBe(413);
   });
});
