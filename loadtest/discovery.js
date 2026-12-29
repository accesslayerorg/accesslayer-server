import http from 'k6/http';
import { check, sleep } from 'k6';

const BASE_URL = __ENV.BASE_URL || 'http://localhost:3000';

export const options = {
   vus: 5,
   duration: '30s',
   thresholds: {
      'http_req_duration{name:GET /v1/discovery/trending}': ['p(95)<500'],
      'http_req_failed{name:GET /v1/discovery/trending}': ['rate<0.01'],
      'http_req_duration{name:GET /v1/keys/leaderboard}': ['p(95)<500'],
      'http_req_failed{name:GET /v1/keys/leaderboard}': ['rate<0.01'],
   },
};

/** Discovery feeds: trending keys and the key leaderboard. */
export function discoveryScenario() {
   const trending = http.get(`${BASE_URL}/v1/discovery/trending?limit=20`, {
      tags: { type: 'read', name: 'GET /v1/discovery/trending' },
   });
   check(trending, {
      'GET /v1/discovery/trending status 200': r => r.status === 200,
   });

   const leaderboard = http.get(`${BASE_URL}/v1/keys/leaderboard`, {
      tags: { type: 'read', name: 'GET /v1/keys/leaderboard' },
   });
   check(leaderboard, {
      'GET /v1/keys/leaderboard status 200': r => r.status === 200,
   });
   sleep(0.1);
}

export default discoveryScenario;
