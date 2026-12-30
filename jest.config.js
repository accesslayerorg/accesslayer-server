/** @type {import("jest").Config} **/
const base = {
   testEnvironment: 'node',
   transform: {
      '^.+\\.[tj]sx?$': [
         'ts-jest',
         {
            diagnostics: { warnOnly: true },
            tsconfig: '<rootDir>/tsconfig.jest.json',
         },
      ],
   },
   moduleNameMapper: {
      '^chalk$': '<rootDir>/src/__mocks__/chalk.ts',
      '^k6/crypto$': '<rootDir>/loadtest/__mocks__/k6-crypto.ts',
      '^k6/encoding$': '<rootDir>/loadtest/__mocks__/k6-encoding.ts',
   },
   roots: ['<rootDir>/src', '<rootDir>/loadtest'],
   setupFiles: ['./jest.setup.ts'],
   setupFilesAfterEnv: ['<rootDir>/jest.integration.setup.ts'],
   testEnvironmentOptions: {
      // Jest 30 soft-deletes globals between test files, which recursively
      // rewrites accessors on long-lived objects (e.g. EventEmitter
      // `_eventsCount`) and blows the stack with
      // "RangeError: Maximum call stack size exceeded" when the whole suite
      // runs in a single process (--runInBand in CI). Cleanup is disabled so
      // a leaked global cannot crash the runner.
      globalsCleanup: 'off',
   },
};

module.exports = {
   maxWorkers: 2,
   workerIdleMemoryLimit: '512MB',
   // Two projects separate unit and integration tests. Both auto-discover by
   // filename pattern so new tests are picked up without config edits.
   // Integration tests (*.integration.test.ts or src/__tests__/integration/**)
   // also trigger real-Prisma setup in jest.integration.setup.ts.
   projects: [
      {
         ...base,
         displayName: 'unit',
         testMatch: [
            '<rootDir>/src/**/*.test.ts',
            '<rootDir>/loadtest/**/*.test.ts',
         ],
         testPathIgnorePatterns: [
            '\\.integration\\.test\\.ts$',
            '/src/__tests__/integration/',
         ],
      },
      {
         ...base,
         displayName: 'integration',
         testMatch: [
            '<rootDir>/src/**/*.integration.test.ts',
            '<rootDir>/src/__tests__/integration/**/*.test.ts',
         ],
      },
   ],
};
