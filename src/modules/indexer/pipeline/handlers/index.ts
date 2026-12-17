import { IndexerHandlerRegistry } from '../handler-registry';
import { keysHandlers } from './keys.handlers';
import { marketSocialRewardsHandlers } from './market-social-rewards.handlers';
import { protocolGovernanceHandlers } from './protocol-governance.handlers';
import { feeScheduleLockHandler, tradeHandler } from './trade.handler';
import { walletsOrdersHandlers } from './wallets-orders.handlers';

/**
 * Builds the default indexer handler registry with all domain handlers
 * registered in deterministic priority order.
 */
export function createDefaultHandlerRegistry(): IndexerHandlerRegistry {
   return new IndexerHandlerRegistry()
      .registerMany(keysHandlers)
      .registerMany(walletsOrdersHandlers)
      .registerMany(protocolGovernanceHandlers)
      .registerMany(marketSocialRewardsHandlers)
      .register(feeScheduleLockHandler)
      .register(tradeHandler);
}
