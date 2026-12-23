import { errorHandler } from './error.middleware';
import { BadRequestError, NotFoundError } from '../errors/app-error';
import { logger } from '../utils/logger.utils';
import { RpcTimeoutError } from '../utils/rpc-timeout.utils';
import { ErrorCode } from '../constants/error.constants';
import { mapUnknownRouteError } from '../utils/route-error.utils';

type MockResponse = {
   status: jest.Mock;
   json: jest.Mock;
};

jest.mock('../utils/logger.utils', () => ({
   logger: {
      warn: jest.fn(),
      error: jest.fn(),
   },
}));

describe('Error Middleware', () => {
   beforeEach(() => {
      jest.clearAllMocks();
   });

   it('should warn with structured creator list timeout context and keep the response unchanged', () => {
      const req: any = {
         method: 'GET',
         path: '/api/v1/creators',
         originalUrl: '/api/v1/creators?limit=10&offset=0',
         query: {
            limit: '10',
            offset: '0',
         },
         requestId: 'request-123',
         hostname: 'localhost',
         protocol: 'http',
      };

      const res: MockResponse = {
         status: jest.fn().mockReturnThis(),
         json: jest.fn().mockReturnThis(),
      };

      const timeoutError = new RpcTimeoutError('creatorListQuery', 5000);

      errorHandler(timeoutError, req, res as any, jest.fn());

      expect(logger.warn).toHaveBeenCalledWith(
         expect.objectContaining({
            msg: 'Creator list request timed out',
            requestId: 'request-123',
            route: 'GET /api/v1/creators?limit=10&offset=0',
            queryParams: {
               limit: '10',
               offset: '0',
            },
            elapsedMs: 5000,
            timeoutMs: 5000,
         })
      );
      expect(res.status).toHaveBeenCalledWith(500);
      expect(res.json).toHaveBeenCalledWith(
         expect.objectContaining({
            success: false,
            requestId: 'request-123',
            error: {
               code: expect.any(String),
               message: expect.any(String),
            },
         })
      );
   });

   it.each([
      [new BadRequestError('Invalid input'), 400, ErrorCode.BAD_REQUEST],
      [new NotFoundError('Creator not found'), 404, ErrorCode.NOT_FOUND],
   ])(
      'maps typed errors to their declared status and code',
      (error, status, code) => {
         const req: any = {
            method: 'GET',
            path: '/test',
            originalUrl: '/test',
            query: {},
            requestId: 'request-123',
            hostname: 'localhost',
            protocol: 'http',
            headers: {},
         };
         const res: MockResponse = {
            status: jest.fn().mockReturnThis(),
            json: jest.fn().mockReturnThis(),
         };

         errorHandler(error, req, res as any, jest.fn());

         expect(res.status).toHaveBeenCalledWith(status);
         expect(res.json).toHaveBeenCalledWith({
            success: false,
            requestId: 'request-123',
            error: {
               code,
               message: error.message,
            },
         });
      }
   );

   it('maps untyped errors with forged status properties to a safe 500 response', () => {
      const error = Object.assign(new Error('database connection details'), {
         statusCode: 404,
         errorCode: ErrorCode.NOT_FOUND,
      });
      const result = mapUnknownRouteError(error, {
         requestId: 'request-123',
         includeDebug: false,
      });

      expect(result).toEqual({
         statusCode: 500,
         body: {
            success: false,
            requestId: 'request-123',
            error: {
               code: ErrorCode.INTERNAL_ERROR,
               message: 'Internal server error',
            },
         },
      });
   });
});
