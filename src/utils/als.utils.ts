import { AsyncLocalStorage } from 'async_hooks';
import crypto from 'crypto';

export interface RequestContext {
   path?: string;
   method?: string;
   requestId?: string;
   /** Trace ID for this request's call stack; equal to requestId. */
   traceId?: string;
   /** Unique id for a scheduled/background run that has no HTTP request. */
   runId?: string;
}

export const requestContextStorage = new AsyncLocalStorage<RequestContext>();

/** The context active for the current async call stack, if any. */
export function getRequestContext(): RequestContext | undefined {
   return requestContextStorage.getStore();
}

/**
 * Runs `fn` with `context` active so every log and outbound call made inside it
 * is correlated. Each call gets its own store, so concurrent runs stay
 * isolated.
 */
export function runWithRequestContext<T>(
   context: RequestContext,
   fn: () => T
): T {
   return requestContextStorage.run(context, fn);
}

/**
 * Correlation headers for outbound calls. Downstream services honour
 * `X-Request-ID`, so forwarding it stitches their logs to ours. Returns an
 * empty object when there is no active request or run context.
 */
export function correlationHeaders(): Record<string, string> {
   const context = getRequestContext();
   const id = context?.requestId ?? context?.traceId;
   return id ? { 'X-Request-ID': id, 'X-Trace-Id': id } : {};
}

/**
 * Runs one scheduled job pass under a fresh, unique run id, so its logs can be
 * told apart from every other pass even when there is no HTTP request to
 * correlate with.
 */
export function runScheduledJob<T>(
   name: string,
   fn: () => Promise<T>
): Promise<T> {
   const runId = `job_${crypto.randomUUID()}`;
   return runWithRequestContext(
      { path: name, method: 'JOB', runId, traceId: runId },
      fn
   );
}
