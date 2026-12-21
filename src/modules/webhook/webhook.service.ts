import { prisma } from '../../utils/prisma.utils';

export interface WebhookSubscription {
   url: string;
   events: string[];
}

export async function upsertWebhookSubscription(url: string, events: string[]) {
   // The Prisma schema has no webhookSubscription model yet; this dynamic
   // delegate remains an explicit exception until the model is introduced.
   return (prisma as any).webhookSubscription.upsert({
      where: { url },
      create: { url, events },
      update: { events },
   });
}

export async function findMatchingSubscriptions(
   eventType: 'buy' | 'sell'
): Promise<WebhookSubscription[]> {
): Promise<{ url: string; events?: string[] }[]> {
   // Keep in sync with upsertWebhookSubscription's temporary schema exception.
   return (prisma as any).webhookSubscription.findMany({
      where: {
         events: {
            has: eventType,
         },
      },
   }) as { url: string; events?: string[] }[];
}
