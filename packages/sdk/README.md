# @accesslayer/sdk

TypeScript SDK generated from `docs/openapi.json`.

## Quick start

```ts
import { createAccessLayerClient } from '@accesslayer/sdk';

const client = createAccessLayerClient({
   baseUrl: 'http://localhost:3000',
   apiKey: process.env.ACCESSLAYER_API_KEY,
});

const keys = await client.GET('/creators/keys');
const trades = await client.GET('/creators/{creatorId}/trades', {
   params: { path: { creatorId: 'creator_123' } },
});
```

## Generate

```bash
pnpm --filter @accesslayer/sdk run generate
```

## CI freshness check

```bash
pnpm --filter @accesslayer/sdk run check:generated
```

## Test

```bash
pnpm --filter @accesslayer/sdk test
```

Vitest runs `packages/sdk/test/**/*.test.ts`, covering error responses (`toApiError` and client error handling), authentication headers, and cursor pagination against the generated schema.

## Build

```bash
pnpm --filter @accesslayer/sdk run build
```

Compiles ESM JavaScript and type declarations into `dist/` (`dist/index.js` and `dist/index.d.ts` are the package entry points).

## Verify the packed package

CI packs the built package and installs the tarball in a clean temporary project outside the repository to verify that `@accesslayer/sdk` installs and imports correctly. Run the same check locally with:

```bash
pnpm --filter @accesslayer/sdk run build
PACK_DIR="$(mktemp -d)"
CONSUMER_DIR="$(mktemp -d)"
pnpm --filter @accesslayer/sdk pack --pack-destination "$PACK_DIR"
TARBALL="$(find "$PACK_DIR" -maxdepth 1 -name '*.tgz' -print -quit)"
cd "$CONSUMER_DIR"
pnpm init
pnpm add "$TARBALL"
node --input-type=module -e "import { createAccessLayerClient } from '@accesslayer/sdk'; console.log(typeof createAccessLayerClient);"
```

## CI gating

`.github/workflows/sdk-test.yml` runs generation, tests, build, and the packed-package check on pull requests touching `packages/sdk/**` or `docs/openapi.json`. `sdk-publish.yml` calls the same workflow and requires it to succeed before publishing a `sdk-v*` tag.
