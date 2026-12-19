// Flat config format for ESLint (used when file is named `eslint.config.js`)
const tsPlugin = require('@typescript-eslint/eslint-plugin');

module.exports = [
   {
      ignores: [
         'dist/**',
         'build/**',
         'node_modules/**',
         'loadtest/*.js',
         'loadtest/lib/*.js',
      ],
   },
   {
      files: ['**/*.{js,jsx,ts,tsx}'],
      languageOptions: {
         parser: require('@typescript-eslint/parser'),
      },
      plugins: {
         '@typescript-eslint': tsPlugin,
      },
      rules: {
         'no-unused-vars': 'off',
         '@typescript-eslint/no-unused-vars': [
            'error',
            {
               args: 'all',
               argsIgnorePattern: '^_',
               caughtErrors: 'all',
               caughtErrorsIgnorePattern: '^_',
               destructuredArrayIgnorePattern: '^_',
               varsIgnorePattern: '^_',
               ignoreRestSiblings: true,
            },
         ],
         // #1469: Math.random() is not a secure source. Use
         // generateSecureId() from src/utils/secure-id.utils.ts (or node:crypto)
         // for IDs. Only jitter/retry helpers below may use it.
         'no-restricted-properties': [
            'error',
            {
               object: 'Math',
               property: 'random',
               message:
                  'Math.random() is not allowed: use generateSecureId() from src/utils/secure-id.utils.ts or node:crypto. Only jitter/retry helpers may use it.',
            },
         ],
      },
   },
   {
      // Non-security randomness: delay jitter and retry backoff.
      files: [
         'src/utils/jitter.utils.ts',
         'src/utils/retry-delay.utils.ts',
         'src/workers/cache-warmer.worker.ts',
      ],
      rules: {
         'no-restricted-properties': 'off',
      },
   },
];
