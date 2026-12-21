// Flat config format for ESLint (used when file is named `eslint.config.js`)
const js = require('@eslint/js');
const tsPlugin = require('@typescript-eslint/eslint-plugin');
const globals = require('globals');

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
         globals: {
            ...globals.node,
         },
      },
      plugins: {
         '@typescript-eslint': tsPlugin,
      },
      rules: {
         ...js.configs.recommended.rules,
         ...tsPlugin.configs.recommended.rules,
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
         // Keep existing recommended-rule findings visible while ratcheting them.
         '@typescript-eslint/no-explicit-any': 'warn',
         '@typescript-eslint/no-require-imports': 'warn',
         '@typescript-eslint/no-namespace': 'warn',
         'no-empty': 'warn',
         'no-control-regex': 'warn',
         'no-redeclare': 'warn',
         'no-loss-of-precision': 'warn',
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
         // #1403: retired folder layout. Middleware lives only in
         // src/middlewares, and feature routes live inside their module under
         // src/modules/<feature>/.
         'no-restricted-imports': [
            'error',
            {
               patterns: [
                  {
                     group: [
                        './routes/*',
                        '../routes/*',
                        '../../routes/*',
                        '../../../routes/*',
                        './middleware/*',
                        '../middleware/*',
                        '../../middleware/*',
                        '../../../middleware/*',
                     ],
                     message:
                        'Retired path: middleware belongs in src/middlewares and feature routes belong in src/modules/<feature>/ (see CONTRIBUTING.md).',
                  },
               ],
            },
         ],
      },
   },
   {
      files: ['**/*.{ts,tsx}'],
      rules: {
         // TypeScript performs identifier and type checking more accurately.
         'no-undef': 'off',
      },
   },
   {
      files: [
         'src/types/auth.types.ts',
         'src/middlewares/stellar-signature.middleware.ts',
         'src/constants/error.constants.ts',
         'src/modules/admin/admin.controllers.ts',
         'src/modules/alerts/alert.controllers.ts',
         'src/modules/alerts/alert.schemas.ts',
         'src/modules/alerts/alert.service.ts',
         'src/modules/announcements/announcements.controller.ts',
         'src/modules/announcements/announcements.service.ts',
         'src/modules/announcements/announcements.types.ts',
         'src/modules/creator/creator-proposals.controller.ts',
         'src/modules/creator/creator-proposals.schemas.ts',
         'src/modules/creator/creator.routes.ts',
         'src/modules/creator/sell.controller.ts',
         'src/modules/creators/creators.controllers.ts',
         'src/modules/dividends/dividend.controllers.ts',
         'src/modules/events/events.controllers.ts',
         'src/modules/freeze/freeze.controllers.ts',
         'src/modules/subscriptions/subscription.controllers.ts',
         'src/modules/trading/multi-buy.controllers.ts',
         'src/modules/trading/multi-buy.service.ts',
         'src/modules/webhook/webhook.controllers.ts',
         'src/modules/webhooks/webhook.controllers.ts',
      ],
      rules: {
         '@typescript-eslint/no-explicit-any': 'error',
      },
   },
   {
      files: [
         '**/*.{test,spec}.{js,jsx,ts,tsx}',
         '**/__tests__/**/*.{js,jsx,ts,tsx}',
         'jest*.setup.ts',
      ],
      languageOptions: {
         globals: {
            ...globals.jest,
         },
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
