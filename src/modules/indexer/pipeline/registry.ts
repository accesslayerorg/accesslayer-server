import type {
   IndexerEventHandler,
   IndexerHandlerRegistry,
   PredicateHandlerDefinition,
} from './types';

interface RegisteredEntry {
   handler: IndexerEventHandler;
   registrationIndex: number;
}

/**
 * Creates a standalone handler registry.
 *
 * Handlers are returned sorted by ascending `order` (defaulting to the
 * registration index when omitted), with ties broken by registration order.
 * This guarantees deterministic dispatch regardless of import timing.
 */
export function createHandlerRegistry(): IndexerHandlerRegistry {
   const entries: RegisteredEntry[] = [];
   const ids = new Set<string>();
   let nextIndex = 0;

   const registry: IndexerHandlerRegistry = {
      register(handler) {
         if (ids.has(handler.id)) {
            throw new Error(
               `Indexer handler with id "${handler.id}" is already registered`
            );
         }
         ids.add(handler.id);
         entries.push({ handler, registrationIndex: nextIndex++ });
         return registry;
      },

      registerPredicate(definition: PredicateHandlerDefinition) {
         return registry.register({
            id: definition.id,
            domain: definition.domain,
            order: definition.order,
            eventTypes: definition.eventTypes,
            select: events => events.filter(definition.matches),
            handle: definition.handle,
         });
      },

      getHandlers() {
         return [...entries]
            .sort((a, b) => {
               const orderA = a.handler.order ?? a.registrationIndex;
               const orderB = b.handler.order ?? b.registrationIndex;
               if (orderA !== orderB) {
                  return orderA - orderB;
               }
               return a.registrationIndex - b.registrationIndex;
            })
            .map(entry => entry.handler);
      },

      listDomains() {
         return [...new Set(entries.map(entry => entry.handler.domain))].sort();
      },

      has(id) {
         return ids.has(id);
      },

      clear() {
         entries.length = 0;
         ids.clear();
         nextIndex = 0;
      },
   };

   return registry;
}

/**
 * Shared default registry used by `processIndexerEvents`.
 * Domain modules register their handlers here during initialization.
 */
export const defaultHandlerRegistry: IndexerHandlerRegistry =
   createHandlerRegistry();
