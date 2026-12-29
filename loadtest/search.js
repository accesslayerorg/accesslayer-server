import http from 'k6/http';
import { check, sleep } from 'k6';

const BASE_URL = __ENV.BASE_URL || 'http://localhost:3000';
const TERMS = ['ali', 'bob', 'crea', 'seed', 'key', 'art', 'dev', 'mus'];

export const options = {
   vus: 5,
   duration: '30s',
   thresholds: {
      'http_req_duration{name:GET /v1/keys/search}': ['p(95)<400'],
      'http_req_failed{name:GET /v1/keys/search}': ['rate<0.01'],
   },
};

/** Search and autocomplete: short prefixes of increasing length. */
export function searchScenario() {
   const term = TERMS[Math.floor(Math.random() * TERMS.length)];
   for (let length = 3; length <= term.length + 1; length += 1) {
      const res = http.get(
         `${BASE_URL}/v1/keys/search?q=${encodeURIComponent(term.slice(0, length))}`,
         { tags: { type: 'read', name: 'GET /v1/keys/search' } }
      );
      check(res, {
         'GET /v1/keys/search status 200': r => r.status === 200,
         'GET /v1/keys/search has items': r => {
            try {
               return Array.isArray(JSON.parse(r.body).data?.items);
            } catch (_e) {
               return false;
            }
         },
      });
      sleep(0.05);
   }
}

export default searchScenario;
