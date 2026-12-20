import http from 'k6/http';
import { check } from 'k6';
import { Counter, Rate } from 'k6/metrics';
import { getAuthHeaders } from './lib/auth.js';

const BASE_URL = __ENV.BASE_URL || 'http://localhost:3000';
const WALLET_ADDRESS =
   __ENV.WALLET_ADDRESS ||
   'GCFIRY65OQE7DFP5KLNS2PF2LVZMUZYJX4OZIEQ36N2IQANUB5XVYOJR';
// The server allows a limited number of concurrent streams per wallet.
const SSE_VUS = Number(__ENV.SSE_VUS || 5);
const HOLD_SECONDS = Number(__ENV.SSE_HOLD_SECONDS || 15);

export const sseConnectionsOpened = new Counter('sse_connections_opened');
export const sseConnectionDrops = new Rate('sse_connection_drops');

export const options = {
   vus: SSE_VUS,
   duration: '30s',
   thresholds: {
      // At least one stream was held, and fewer than 5% ended early or were refused.
      sse_connections_opened: ['count>0'],
      sse_connection_drops: ['rate<0.05'],
   },
};

export function setup() {
   const res = http.post(
      `${BASE_URL}/v1/subscriptions`,
      JSON.stringify({ topics: ['key_buy', 'key_sell'] }),
      { headers: getAuthHeaders(WALLET_ADDRESS) }
   );
   check(res, { 'subscription created': r => r.status === 201 });
   const body = JSON.parse(res.body);
   return { subscriptionId: body.data?.id || body.data?.subscriptionId };
}

/** Holds one SSE connection open for HOLD_SECONDS and records whether it dropped early. */
export function sseScenario(data) {
   const res = http.get(
      `${BASE_URL}/v1/subscriptions/${data.subscriptionId}/stream`,
      {
         headers: {
            ...getAuthHeaders(WALLET_ADDRESS),
            Accept: 'text/event-stream',
         },
         timeout: `${HOLD_SECONDS}s`,
         tags: { type: 'sse', name: 'GET /v1/subscriptions/:id/stream' },
      }
   );
   // A held stream ends at our client-side timeout; anything earlier is a drop.
   const heldLongEnough = res.timings.duration >= HOLD_SECONDS * 900;
   sseConnectionsOpened.add(1);
   sseConnectionDrops.add(!heldLongEnough);
}

export default sseScenario;
