// src/utils/version.utils.test.ts
import {
   getBuildMetadata,
   resetBuildMetadataCache,
} from './version.utils';

describe('version.utils (#1455)', () => {
   const originalEnv = process.env;

   beforeEach(() => {
      process.env = { ...originalEnv };
      resetBuildMetadataCache();
   });

   afterAll(() => {
      process.env = originalEnv;
      resetBuildMetadataCache();
   });

   it('prefers explicit APP_VERSION and GIT_COMMIT_SHA env vars and truncates SHA to 12 chars', () => {
      process.env.APP_VERSION = '1.2.3';
      process.env.GIT_COMMIT_SHA = 'abcdef1234567890abcdef1234567890abcdef12';

      const meta = getBuildMetadata();
      expect(meta).toEqual({
         version: '1.2.3',
         commit: 'abcdef123456',
      });
   });

   it('caches build metadata across repeated calls', () => {
      process.env.APP_VERSION = '2.0.0';
      process.env.APP_COMMIT_SHA = '111111111111';
      const first = getBuildMetadata();

      process.env.APP_VERSION = '9.9.9';
      const second = getBuildMetadata();
      expect(second).toBe(first);
      expect(second.version).toBe('2.0.0');
   });
});
