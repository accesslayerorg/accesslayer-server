import { randomUUID } from 'node:crypto';
import type { IncomingMessage, Server } from 'node:http';
import type { Duplex } from 'node:stream';
import { logger } from './logger.utils';

export interface HttpServerTimeoutConfig {
   HTTP_REQUEST_TIMEOUT_MS: number;
   HTTP_HEADERS_TIMEOUT_MS: number;
   HTTP_KEEP_ALIVE_TIMEOUT_MS: number;
}

interface ActiveRequest {
   request: IncomingMessage;
   requestId: string;
}

const activeRequests = new WeakMap<Duplex, ActiveRequest>();

export function configureHttpServerTimeouts(
   server: Server,
   config: HttpServerTimeoutConfig
): void {
   server.requestTimeout = config.HTTP_REQUEST_TIMEOUT_MS;
   server.headersTimeout = config.HTTP_HEADERS_TIMEOUT_MS;
   server.keepAliveTimeout = config.HTTP_KEEP_ALIVE_TIMEOUT_MS;

   server.on('request', (request, response) => {
      const requestWithId = request as IncomingMessage & {
         requestId?: string;
      };
      const requestIdHeader = request.headers['x-request-id'];
      const requestId =
         requestWithId.requestId ||
         (Array.isArray(requestIdHeader)
            ? requestIdHeader[0]?.trim()
            : requestIdHeader?.trim()) ||
         randomUUID();
      const activeRequest = { request, requestId };
      activeRequests.set(request.socket, activeRequest);

      const clearActiveRequest = () => {
         if (activeRequests.get(request.socket) === activeRequest) {
            activeRequests.delete(request.socket);
         }
      };

      response.once('finish', clearActiveRequest);
      request.socket.once('close', clearActiveRequest);
   });

   server.on('clientError', (error, socket) => {
      const errorCode =
         'code' in error && typeof error.code === 'string'
            ? error.code
            : undefined;

      if (errorCode === 'ERR_HTTP_REQUEST_TIMEOUT') {
         const requestId =
            activeRequests.get(socket)?.requestId ?? randomUUID();
         const message = 'Request timed out. Please try again.';
         const body = Buffer.from(message);

         logger.warn(
            { requestId, code: errorCode },
            'Inbound HTTP request timed out'
         );

         if (socket.destroyed || !socket.writable) {
            socket.destroy();
            return;
         }

         socket.end(
            Buffer.concat([
               Buffer.from(
                  'HTTP/1.1 408 Request Timeout\r\n' +
                     'Connection: close\r\n' +
                     'Content-Type: text/plain; charset=utf-8\r\n' +
                     `Content-Length: ${body.length}\r\n\r\n`
               ),
               body,
            ])
         );
         return;
      }

      const status = errorCode === 'HPE_HEADER_OVERFLOW' ? 431 : 400;
      const statusText =
         status === 431 ? 'Request Header Fields Too Large' : 'Bad Request';
      if (socket.destroyed || !socket.writable) {
         socket.destroy();
         return;
      }

      socket.end(
         `HTTP/1.1 ${status} ${statusText}\r\nConnection: close\r\nContent-Length: 0\r\n\r\n`
      );
   });
}
