import http from 'http';
import type { AddressInfo } from 'net';
import WebSocket from 'ws';
import {
   attachPriceWebSocketGateway,
   broadcastSwapPrice,
   closePriceWebSocketGateway,
} from './price-stream.gateway';

jest.mock('../../utils/logger.utils', () => ({
   logger: {
      debug: jest.fn(),
      info: jest.fn(),
      warn: jest.fn(),
      error: jest.fn(),
   },
}));

function startServer(): Promise<{ server: http.Server; port: number }> {
   const server = http.createServer();
   attachPriceWebSocketGateway(server);
   return new Promise(resolve => {
      server.listen(0, '127.0.0.1', () => {
         const { port } = server.address() as AddressInfo;
         resolve({ server, port });
      });
   });
}

function stopServer(server: http.Server): Promise<void> {
   closePriceWebSocketGateway(server);
   return new Promise(resolve => server.close(() => resolve()));
}

function waitForOpen(ws: WebSocket): Promise<void> {
   return new Promise((resolve, reject) => {
      ws.once('open', () => resolve());
      ws.once('error', reject);
   });
}

function nextMessage(ws: WebSocket): Promise<Record<string, unknown>> {
   return new Promise(resolve => {
      ws.once('message', raw => resolve(JSON.parse(raw.toString())));
   });
}

describe('price-stream.gateway', () => {
   let server: http.Server;
   let port: number;

   beforeEach(async () => {
      const started = await startServer();
      server = started.server;
      port = started.port;
   });

   afterEach(async () => {
      await stopServer(server);
   });

   it('subscribes, receives matching swap broadcasts, and unsubscribes cleanly', async () => {
      const ws = new WebSocket(`ws://127.0.0.1:${port}/ws`);
      await waitForOpen(ws);

      const subAckPromise = nextMessage(ws);
      ws.send(JSON.stringify({ type: 'subscribe', key_id: 'key-1' }));
      await expect(subAckPromise).resolves.toEqual({
         type: 'subscribe',
         key_id: 'key-1',
      });

      const swapPromise = nextMessage(ws);
      broadcastSwapPrice({
         key_id: 'key-2',
         price: '99',
         amount: '1',
         direction: 'sell',
         timestamp: '2026-01-01T00:00:00.000Z',
      });
      broadcastSwapPrice({
         key_id: 'key-1',
         price: '12.5',
         amount: '3',
         direction: 'buy',
         timestamp: '2026-01-01T00:00:01.000Z',
      });
      await expect(swapPromise).resolves.toEqual({
         type: 'swap',
         key_id: 'key-1',
         price: '12.5',
         amount: '3',
         direction: 'buy',
         timestamp: '2026-01-01T00:00:01.000Z',
      });

      const unsubAckPromise = nextMessage(ws);
      ws.send(JSON.stringify({ type: 'unsubscribe', key_id: 'key-1' }));
      await expect(unsubAckPromise).resolves.toEqual({
         type: 'unsubscribe',
         key_id: 'key-1',
      });

      ws.close();
   });

   it('rejects malformed JSON and invalid subscribe payloads with error messages', async () => {
      const ws = new WebSocket(`ws://127.0.0.1:${port}/ws`);
      await waitForOpen(ws);

      const invalidJson = nextMessage(ws);
      ws.send('{not-json');
      await expect(invalidJson).resolves.toEqual({
         type: 'error',
         error: 'Invalid JSON message',
      });

      const badType = nextMessage(ws);
      ws.send(JSON.stringify({ type: 'ping', key_id: 'key-1' }));
      await expect(badType).resolves.toEqual({
         type: 'error',
         error: 'Expected subscribe or unsubscribe with a valid key_id',
      });

      const overlongKey = nextMessage(ws);
      ws.send(JSON.stringify({ type: 'subscribe', key_id: 'k'.repeat(129) }));
      await expect(overlongKey).resolves.toEqual({
         type: 'error',
         error: 'Expected subscribe or unsubscribe with a valid key_id',
      });

      ws.close();
   });

   it('destroys upgrade requests for non-/ws paths', async () => {
      const ws = new WebSocket(`ws://127.0.0.1:${port}/other`);
      await expect(waitForOpen(ws)).rejects.toBeDefined();
   });

   it('cleans up disconnected clients so subsequent broadcasts do not throw', async () => {
      const ws = new WebSocket(`ws://127.0.0.1:${port}/ws`);
      await waitForOpen(ws);

      const ack = nextMessage(ws);
      ws.send(JSON.stringify({ type: 'subscribe', key_id: 'key-close' }));
      await ack;

      const closed = new Promise<void>(resolve =>
         ws.once('close', () => resolve())
      );
      ws.close();
      await closed;

      expect(() =>
         broadcastSwapPrice({
            key_id: 'key-close',
            price: '10',
            amount: '1',
            direction: 'buy',
            timestamp: '2026-01-01T00:00:02.000Z',
         })
      ).not.toThrow();
   });
});
