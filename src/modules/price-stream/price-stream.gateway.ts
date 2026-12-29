import type { IncomingMessage, Server } from 'http';
import { WebSocket, WebSocketServer } from 'ws';
import { z } from 'zod';
import { safeJsonParse } from '../../utils/safe-json.utils';

const PriceStreamClientMessageSchema = z.object({
   type: z.enum(['subscribe', 'unsubscribe']),
   key_id: z
      .string()
      .transform(value => value.trim())
      .refine(value => value.length > 0 && value.length <= 128, {
         message: 'key_id must be between 1 and 128 characters',
      }),
});

export interface SwapPriceEvent {
   key_id: string;
   price: string;
   amount: string;
   direction: 'buy' | 'sell';
   timestamp: string;
}

export interface SpotlightOutbidEvent {
   key_id: string;
   epoch_id: string;
   outbid_wallet: string;
   new_highest_wallet: string;
   new_highest_amount: string;
   previous_highest_amount: string;
   timestamp: string;
}

type SubscribedSocket = WebSocket & {
   subscriptions?: Set<string>;
   walletSubscriptions?: Set<string>;
   isAlive?: boolean;
};

const sockets = new Set<SubscribedSocket>();
const closeHandlers = new WeakMap<Server, () => void>();

/** Attach the price stream at `/ws` and close stale clients every 30 seconds. */
export function attachPriceWebSocketGateway(server: Server): void {
   const gateway = new WebSocketServer({ noServer: true, maxPayload: 8 * 1024 });

   server.on('upgrade', (request: IncomingMessage, socket, head) => {
      let pathname: string;
      try {
         pathname = new URL(request.url ?? '/', 'http://localhost').pathname;
      } catch {
         socket.destroy();
         return;
      }
      if (pathname !== '/ws') {
         socket.destroy();
         return;
      }

      gateway.handleUpgrade(request, socket, head, client => {
         gateway.emit('connection', client, request);
      });
   });

   gateway.on('connection', (client: SubscribedSocket) => {
      client.subscriptions = new Set();
      client.walletSubscriptions = new Set();
      client.isAlive = true;
      sockets.add(client);
      client.on('pong', () => { client.isAlive = true; });
      client.on('message', data => {
         let message: { type?: string; key_id?: string; wallet?: string };
         try {
            message = JSON.parse(data.toString());
         } catch {
            client.send(JSON.stringify({ type: 'error', error: 'Invalid JSON message' }));
            return;
         }

         if (message.type === 'subscribe' || message.type === 'unsubscribe') {
            const keyId = message.key_id?.trim();
            if (!keyId || keyId.length > 128) {
               client.send(JSON.stringify({ type: 'error', error: 'Expected subscribe or unsubscribe with a valid key_id' }));
               return;
            }
            if (message.type === 'subscribe') client.subscriptions?.add(keyId);
            else client.subscriptions?.delete(keyId);
            client.send(JSON.stringify({ type: message.type, key_id: keyId }));
            return;
         }

         if (message.type === 'subscribe_wallet' || message.type === 'unsubscribe_wallet') {
            const wallet = message.wallet?.trim();
            if (!wallet || wallet.length > 128) {
               client.send(JSON.stringify({ type: 'error', error: 'Expected subscribe_wallet or unsubscribe_wallet with a valid wallet' }));
               return;
            }
            if (message.type === 'subscribe_wallet') client.walletSubscriptions?.add(wallet);
            else client.walletSubscriptions?.delete(wallet);
            client.send(JSON.stringify({ type: message.type, wallet }));
            return;
         }

         client.send(JSON.stringify({ type: 'error', error: 'Unsupported message type' }));
         const parsed = safeJsonParse(
            data.toString(),
            PriceStreamClientMessageSchema,
            { source: 'ws.price_stream' }
         );
         if (!parsed.ok) {
            const error =
               parsed.reason === 'invalid_json'
                  ? 'Invalid JSON message'
                  : 'Expected subscribe or unsubscribe with a valid key_id';
            client.send(JSON.stringify({ type: 'error', error }));
            return;
         }

         const { type, key_id: keyId } = parsed.data;
         if (type === 'subscribe') client.subscriptions?.add(keyId);
         else client.subscriptions?.delete(keyId);
         client.send(JSON.stringify({ type, key_id: keyId }));
      });
      client.on('close', () => sockets.delete(client));
      client.on('error', () => sockets.delete(client));
   });

   const heartbeat = setInterval(() => {
      for (const client of sockets) {
         if (client.isAlive === false) {
            sockets.delete(client);
            client.terminate();
            continue;
         }
         client.isAlive = false;
         client.ping();
      }
   }, 30_000);
   heartbeat.unref();
   const close = () => {
      clearInterval(heartbeat);
      for (const client of sockets) client.terminate();
      sockets.clear();
      gateway.close();
   };
   closeHandlers.set(server, close);
   server.once('close', close);
}

/** Close WebSocket clients before the HTTP server drains its connections. */
export function closePriceWebSocketGateway(server: Server): void {
   const close = closeHandlers.get(server);
   if (close) {
      closeHandlers.delete(server);
      close();
   }
}

/** Publish an indexed bonding-curve trade to clients subscribed to its key. */
export function broadcastSwapPrice(event: SwapPriceEvent): void {
   const payload = JSON.stringify({ type: 'swap', ...event });
   for (const client of sockets) {
      if (client.readyState === WebSocket.OPEN && client.subscriptions?.has(event.key_id)) {
         client.send(payload);
      }
   }
}

/** Publish spotlight outbid event to clients subscribed to the outbid wallet. */
export function broadcastSpotlightOutbid(event: SpotlightOutbidEvent): void {
   const payload = JSON.stringify({ type: 'spotlight_outbid', ...event });
   for (const client of sockets) {
      if (client.readyState === WebSocket.OPEN && client.walletSubscriptions?.has(event.outbid_wallet)) {
         client.send(payload);
      }
   }
}
