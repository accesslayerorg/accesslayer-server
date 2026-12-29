import {
   createServer,
   get,
   type ClientRequest,
   type IncomingMessage,
   type Server,
} from 'node:http';
import net from 'node:net';
import { logger } from './logger.utils';
import { configureHttpServerTimeouts } from './http-server-timeouts.utils';

const testTimeouts = {
   HTTP_REQUEST_TIMEOUT_MS: 100,
   HTTP_HEADERS_TIMEOUT_MS: 100,
   HTTP_KEEP_ALIVE_TIMEOUT_MS: 50,
};

function listen(server: Server): Promise<number> {
   return new Promise((resolve, reject) => {
      server.once('error', reject);
      server.listen(0, '127.0.0.1', () => {
         const address = server.address();
         if (!address || typeof address === 'string') {
            reject(new Error('Expected a TCP server address'));
            return;
         }
         resolve(address.port);
      });
   });
}

function close(server: Server): Promise<void> {
   return new Promise((resolve, reject) => {
      server.close(error => (error ? reject(error) : resolve()));
   });
}

describe('configureHttpServerTimeouts', () => {
   it('responds with 408 and logs the request ID for a slow request body', async () => {
      const warn = jest
         .spyOn(logger, 'warn')
         .mockImplementation(() => undefined);
      const server = createServer((request, response) => {
         request.on('data', () => {});
         request.on('end', () => response.end('ok'));
      });
      configureHttpServerTimeouts(server, testTimeouts);
      server.connectionsCheckingInterval = 25;

      try {
         const port = await listen(server);
         const responseText = await new Promise<string>((resolve, reject) => {
            const socket = net.connect(port, '127.0.0.1', () => {
               socket.write(
                  'POST /slow HTTP/1.1\r\n' +
                     'Host: localhost\r\n' +
                     'Content-Length: 20\r\n' +
                     'X-Request-ID: slow-request-id\r\n\r\nabc'
               );
            });
            let response = '';
            socket.setTimeout(2000, () => {
               socket.destroy(new Error('Timed out waiting for HTTP 408'));
            });
            socket.on('data', chunk => {
               response += chunk.toString();
            });
            socket.on('end', () => resolve(response));
            socket.on('error', reject);
         });

         expect(responseText).toContain('HTTP/1.1 408 Request Timeout');
         expect(responseText).toContain('Request timed out. Please try again.');
         expect(warn).toHaveBeenCalledWith(
            { requestId: 'slow-request-id', code: 'ERR_HTTP_REQUEST_TIMEOUT' },
            'Inbound HTTP request timed out'
         );
      } finally {
         warn.mockRestore();
         await close(server);
      }
   });

   it('does not close an active SSE response after the keep-alive timeout', async () => {
      let heartbeat: NodeJS.Timeout | undefined;
      const server = createServer((_request, response) => {
         response.writeHead(200, { 'Content-Type': 'text/event-stream' });
         response.write(': connected\n\n');
         heartbeat = setInterval(() => response.write(': heartbeat\n\n'), 10);
      });
      configureHttpServerTimeouts(server, testTimeouts);

      try {
         const port = await listen(server);
         const response = await new Promise<{
            response: IncomingMessage;
            request: ClientRequest;
         }>((resolve, reject) => {
            const request = get(`http://127.0.0.1:${port}/events`, response =>
               resolve({ response, request })
            );
            request.once('error', reject);
         });

         await new Promise(resolve => setTimeout(resolve, 150));
         expect(response.response.statusCode).toBe(200);
         expect(response.response.destroyed).toBe(false);

         response.response.destroy();
         response.request.destroy();
      } finally {
         if (heartbeat) clearInterval(heartbeat);
         await close(server);
      }
   });
});
