import type { IndexerHandlerRegistry } from '../types';
import { registerTradeHandlers } from './trade.handler';
import { registerKeysHandlers } from './keys.handler';
import { registerGovernanceHandlers } from './governance.handler';
import { registerWalletsHandlers } from './wallets.handler';
import { registerMarketsHandlers } from './markets.handler';
import { registerSocialHandlers } from './social.handler';

/**
 * Registers all built-in domain handlers on the provided registry.
 *
 * Each handler carries an explicit `order` matching the historical execution
 * sequence in `processIndexerEvents`. To add a new event type, register a
 * handler in the appropriate domain module under `pipeline/handlers/` (or
 * create a new domain module and call it from here).
 */
export function registerDefaultDomainHandlers(
   registry: IndexerHandlerRegistry
): IndexerHandlerRegistry {
   registerKeysHandlers(registry);
   registerWalletsHandlers(registry);
   registerTradeHandlers(registry);
   registerGovernanceHandlers(registry);
   registerMarketsHandlers(registry);
   registerSocialHandlers(registry);
   return registry;
}

export {
   registerTradeHandlers,
   processTradeEvents,
   processSunsetFlaggedEvents,
   isTradeEvent,
   TRADE_EVENT_TYPES,
   type TradeEventProcessingOptions,
} from './trade.handler';
export { registerKeysHandlers } from './keys.handler';
export { registerGovernanceHandlers } from './governance.handler';
export { registerWalletsHandlers } from './wallets.handler';
export { registerMarketsHandlers } from './markets.handler';
export { registerSocialHandlers } from './social.handler';
