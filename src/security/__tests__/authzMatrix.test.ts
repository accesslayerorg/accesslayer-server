import { isAuthorizedForRoute, type RouteAuthRule } from '../authzMatrix';

const MUTATING_ROUTE_MATRIX: RouteAuthRule[] = [
   { method: 'POST', path: '/v1/keys/:id/metadata', requiredActor: 'owner' },
   {
      method: 'POST',
      path: '/v1/admin/price-anomalies/resolve',
      requiredActor: 'admin',
   },
   {
      method: 'POST',
      path: '/v1/auth/nonce',
      requiredActor: 'public',
      publicJustification: 'Issues unauthenticated login challenge nonce',
   },
];

describe('Ownership authorization matrix (#1408)', () => {
   it('rejects anonymous and wrong-wallet requests on owner/admin routes', () => {
      for (const rule of MUTATING_ROUTE_MATRIX) {
         if (rule.requiredActor === 'public') {
            expect(rule.publicJustification).toBeTruthy();
            continue;
         }
         expect(isAuthorizedForRoute(rule, 'anonymous')).toBe(false);
         expect(isAuthorizedForRoute(rule, 'wrong_wallet')).toBe(false);
         expect(isAuthorizedForRoute(rule, 'admin')).toBe(true);
      }
   });
});
