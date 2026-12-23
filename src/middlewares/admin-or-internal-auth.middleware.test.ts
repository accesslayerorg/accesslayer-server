import { Request, Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';
import { requireAdminOrInternalApiKey } from './admin-or-internal-auth.middleware';
import { envConfig } from '../config';

jest.mock('../utils/expired-token-log.utils', () => ({
   logExpiredTokenRejection: jest.fn(),
}));

function mockResponse(): Response & { statusCode: number; body: any } {
   const res = {
      statusCode: 0,
      body: undefined as any,
   } as any;
   res.status = (code: number) => {
      res.statusCode = code;
      return res;
   };
   res.json = (payload: any) => {
      res.body = payload;
      return res;
   };
   return res;
}

function mockRequest(headers: Record<string, string> = {}): Request {
   return { headers } as unknown as Request;
}

describe('requireAdminOrInternalApiKey', () => {
   const next: NextFunction = jest.fn();

   beforeEach(() => {
      (next as jest.Mock).mockReset();
   });

   it('rejects anonymous requests', () => {
      const req = mockRequest();
      const res = mockResponse();

      requireAdminOrInternalApiKey(req, res, next);

      expect(res.statusCode).toBe(401);
      expect(next).not.toHaveBeenCalled();
   });

   it('allows valid internal service key', () => {
      (envConfig as any).INTERNAL_SERVICE_KEY = 'test-internal-key';
      const req = mockRequest({
         'x-internal-service-key': 'test-internal-key',
      });
      const res = mockResponse();

      requireAdminOrInternalApiKey(req, res, next);

      expect(next).toHaveBeenCalledTimes(1);
      expect(res.statusCode).toBe(0);
      (envConfig as any).INTERNAL_SERVICE_KEY = undefined;
   });

   it('rejects invalid internal service key', () => {
      (envConfig as any).INTERNAL_SERVICE_KEY = 'test-internal-key';
      const req = mockRequest({ 'x-internal-service-key': 'wrong-key' });
      const res = mockResponse();

      requireAdminOrInternalApiKey(req, res, next);

      expect(res.statusCode).toBe(401);
      expect(next).not.toHaveBeenCalled();
      (envConfig as any).INTERNAL_SERVICE_KEY = undefined;
   });

   it('allows valid admin bearer token', () => {
      const token = jwt.sign(
         { sub: 'admin-1', role: 'admin' },
         envConfig.JWT_SECRET
      );
      const req = mockRequest({ authorization: `Bearer ${token}` });
      const res = mockResponse();

      requireAdminOrInternalApiKey(req, res, next);

      expect(next).toHaveBeenCalledTimes(1);
   });

   it('rejects non-admin bearer token', () => {
      const token = jwt.sign(
         { sub: 'user-1', role: 'user' },
         envConfig.JWT_SECRET
      );
      const req = mockRequest({ authorization: `Bearer ${token}` });
      const res = mockResponse();

      requireAdminOrInternalApiKey(req, res, next);

      expect(res.statusCode).toBe(401);
      expect(next).not.toHaveBeenCalled();
   });
});
