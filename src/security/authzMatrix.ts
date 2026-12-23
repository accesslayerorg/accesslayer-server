export type ActorRole = 'anonymous' | 'wrong_wallet' | 'owner' | 'admin';

export interface RouteAuthRule {
   method: 'POST' | 'PUT' | 'PATCH' | 'DELETE';
   path: string;
   requiredActor: 'owner' | 'admin' | 'public';
   publicJustification?: string;
}

export function isAuthorizedForRoute(
   rule: RouteAuthRule,
   actor: ActorRole
): boolean {
   if (rule.requiredActor === 'public') return true;
   if (actor === 'admin') return true;
   if (rule.requiredActor === 'owner' && actor === 'owner') return true;
   return false;
}
