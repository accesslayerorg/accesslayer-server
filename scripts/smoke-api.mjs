const baseUrl = process.argv[2];
let base;
try {
   base = new URL(baseUrl);
   if (
      !['http:', 'https:'].includes(base.protocol) ||
      base.username ||
      base.password ||
      base.search ||
      base.hash
   ) {
      throw new Error(
         'Expected an HTTP(S) base URL without credentials, query, or fragment'
      );
   }
} catch (error) {
   console.error(
      `Usage: node scripts/smoke-api.mjs <base-url> (${error.message})`
   );
   process.exit(1);
}

const hasChecks = (body, names) =>
   typeof body?.timestamp === 'string' &&
   Number.isFinite(Date.parse(body.timestamp)) &&
   Array.isArray(body.checks) &&
   names.every(name =>
      body.checks.some(check => check?.name === name && check.status === 'ok')
   );

const discovery = body =>
   body?.success === true &&
   Array.isArray(body.data?.items) &&
   Number.isFinite(body.data.cached_at) &&
   body.data.items.length <= 1 &&
   body.data.items.every(
      item =>
         typeof item?.key_id === 'string' &&
         typeof item.handle === 'string' &&
         typeof item.name === 'string' &&
         typeof item.price === 'string' &&
         typeof item.volume_24h === 'string' &&
         (item.change_24h === null || Number.isFinite(item.change_24h))
   );

const endpoints = [
   [
      '/api/v1/health',
      body =>
         body?.success === true &&
         body.status === 'ok' &&
         hasChecks(body, ['database', 'redis', 'horizon']),
   ],
   [
      '/api/v1/health/ready',
      body => body?.ready === true && hasChecks(body, ['database', 'cache']),
   ],
   [
      '/api/v1/discovery/new?limit=1',
      body =>
         discovery(body) &&
         body.data.items.every(
            item =>
               typeof item.deployed_at === 'string' &&
               Number.isFinite(Date.parse(item.deployed_at))
         ),
   ],
   [
      '/api/v1/discovery/trending?limit=1',
      body =>
         discovery(body) &&
         body.data.items.every(item =>
            ['hot', 'rising', 'active'].includes(item.velocity_badge)
         ),
   ],
];

for (const [path, validate] of endpoints) {
   const start = performance.now();
   try {
      const response = await fetch(base.href.replace(/\/+$/, '') + path, {
         headers: { accept: 'application/json' },
         redirect: 'manual',
         signal: AbortSignal.timeout(10_000),
      });
      if (response.status !== 200) {
         await response.body?.cancel();
         throw new Error(`expected HTTP 200, got ${response.status}`);
      }
      if (!response.headers.get('content-type')?.includes('application/json')) {
         await response.body?.cancel();
         throw new Error('expected an application/json response');
      }
      if (!validate(await response.json()))
         throw new Error('unexpected response shape or health status');
      console.log(`PASS ${path} (${Math.round(performance.now() - start)} ms)`);
   } catch (error) {
      console.error(
         `FAIL ${path} (${Math.round(performance.now() - start)} ms): ${error.message}`
      );
      process.exitCode = 1;
   }
}
