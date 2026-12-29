import {
   processSocialMetadataEvents,
   SOCIAL_METADATA_UPDATED_EVENT_TYPE,
} from '../../social-metadata-indexer.service';
import { processSubscriptionCreatedEvent } from '../../../keys/subscription-status.service';
import type { IndexerHandlerRegistry } from '../types';

export function registerSocialHandlers(registry: IndexerHandlerRegistry): void {
   registry.registerPredicate({
      id: 'social:metadata',
      domain: 'social',
      order: 180,
      eventTypes: [SOCIAL_METADATA_UPDATED_EVENT_TYPE],
      matches: event => event.eventType === SOCIAL_METADATA_UPDATED_EVENT_TYPE,
      handle: async events => {
         await processSocialMetadataEvents(events);
      },
   });

   registry.registerPredicate({
      id: 'social:twap',
      domain: 'social',
      order: 190,
      eventTypes: ['TWAP_UPDATED', 'TWAPUpdated'],
      matches: event =>
         event.eventType === 'TWAP_UPDATED' ||
         event.eventType === 'TWAPUpdated',
      handle: async events => {
         const { processTwapUpdatedEvents } =
            await import('../../twap-indexer.service');
         await processTwapUpdatedEvents(events);
      },
   });

   registry.registerPredicate({
      id: 'social:subscriptions',
      domain: 'social',
      order: 260,
      eventTypes: ['SubscriptionCreated', 'SUBSCRIPTION_CREATED'],
      matches: event =>
         event.eventType === 'SubscriptionCreated' ||
         event.eventType === 'SUBSCRIPTION_CREATED',
      handle: async events => {
         for (const event of events) {
            await processSubscriptionCreatedEvent(
               event as Record<string, unknown>
            );
         }
      },
   });
}
