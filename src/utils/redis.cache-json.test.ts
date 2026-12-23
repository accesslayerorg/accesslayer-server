import { z } from 'zod';
import { logger } from './logger.utils';
import { cacheGetJson } from './redis.utils';

const mockGet = jest.fn();
const mockDel = jest.fn();

jest.mock('./logger.utils', () => ({
   logger: {
      warn: jest.fn(),
      error: jest.fn(),
      info: jest.fn(),
      debug: jest.fn(),
   },
}));

jest.mock('../config', () => ({
   envConfig: {
      ENABLE_REDIS_CACHE: true,
      REDIS_URL: 'redis://localhost:6379',
      MODE: 'test',
   },
}));

jest.mock('ioredis', () => ({
   Redis: jest.fn().mockImplementation(() => ({
      get: mockGet,
      del: mockDel,
      on: jest.fn(),
      quit: jest.fn().mockResolvedValue('OK'),
      disconnect: jest.fn(),
      status: 'ready',
   })),
}));

const mockedWarn = logger.warn as jest.Mock;

describe('cacheGetJson', () => {
   const PayloadSchema = z.object({
      id: z.string().min(1),
      balance: z.number().nonnegative(),
   });

   beforeEach(() => {
      jest.clearAllMocks();
      (globalThis as Record<string, unknown>).__accesslayerRedis = undefined;
      mockDel.mockResolvedValue(1);
   });

   it('returns validated payload when Redis JSON matches schema', async () => {
      mockGet.mockResolvedValueOnce('{"id":"key-1","balance":42}');

      const result = await cacheGetJson(
         'cache:key-1',
         PayloadSchema,
         'redis.test'
      );

      expect(result).toEqual({ id: 'key-1', balance: 42 });
      expect(mockDel).not.toHaveBeenCalled();
      expect(mockedWarn).not.toHaveBeenCalled();
   });

   it('removes invalid schema entries and logs source without dumping content', async () => {
      mockGet.mockResolvedValueOnce(
         '{"id":"key-1","balance":"secret-bad-data"}'
      );

      const result = await cacheGetJson(
         'cache:bad-schema',
         PayloadSchema,
         'redis.test'
      );

      expect(result).toBeNull();
      expect(mockDel).toHaveBeenCalledWith('cache:bad-schema');
      expect(mockedWarn).toHaveBeenCalledTimes(1);
      const [meta] = mockedWarn.mock.calls[0];
      expect(meta).toMatchObject({
         source: 'redis.test',
         key: 'cache:bad-schema',
      });
      expect(JSON.stringify(meta)).not.toContain('secret-bad-data');
   });

   it('removes corrupt non-JSON entries even when no schema is supplied', async () => {
      mockGet.mockResolvedValueOnce('{corrupt-json-secret');

      const result = await cacheGetJson('cache:corrupt');

      expect(result).toBeNull();
      expect(mockDel).toHaveBeenCalledWith('cache:corrupt');
      expect(mockedWarn).toHaveBeenCalledTimes(1);
      const [meta] = mockedWarn.mock.calls[0];
      expect(meta).toMatchObject({
         type: 'redis_cache_corrupt',
         key: 'cache:corrupt',
      });
      expect(JSON.stringify(meta)).not.toContain('corrupt-json-secret');
   });
});
