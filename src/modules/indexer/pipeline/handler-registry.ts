import { DomainEventHandler } from './types';

interface RegisteredEntry {
   handler: DomainEventHandler;
   order: number;
}

/**
 * Registry of domain event handlers executed by the indexer dispatch stage.
 *
 * Handlers are ordered by ascending `priority` (default `100`), with ties
 * broken by registration order so dispatch remains deterministic across runs.
 */
export class IndexerHandlerRegistry {
   private readonly entries = new Map<string, RegisteredEntry>();
   private nextOrder = 0;

   register(handler: DomainEventHandler): this {
      if (!handler.id || handler.id.trim() === '') {
         throw new Error('Handler id must be a non-empty string');
      }
      if (this.entries.has(handler.id)) {
         throw new Error(
            `Indexer handler "${handler.id}" is already registered`
         );
      }
      this.entries.set(handler.id, {
         handler,
         order: this.nextOrder++,
      });
      return this;
   }

   registerMany(handlers: readonly DomainEventHandler[]): this {
      for (const handler of handlers) {
         this.register(handler);
      }
      return this;
   }

   unregister(id: string): boolean {
      return this.entries.delete(id);
   }

   get(id: string): DomainEventHandler | undefined {
      return this.entries.get(id)?.handler;
   }

   has(id: string): boolean {
      return this.entries.has(id);
   }

   list(): DomainEventHandler[] {
      return Array.from(this.entries.values())
         .sort((a, b) => {
            const priorityA = a.handler.priority ?? 100;
            const priorityB = b.handler.priority ?? 100;
            if (priorityA !== priorityB) {
               return priorityA - priorityB;
            }
            return a.order - b.order;
         })
         .map(entry => entry.handler);
   }

   clone(): IndexerHandlerRegistry {
      const copy = new IndexerHandlerRegistry();
      for (const handler of this.list()) {
         copy.register(handler);
      }
      return copy;
   }
}
