import {
   correlationHeaders,
   getRequestContext,
   runScheduledJob,
   runWithRequestContext,
} from './als.utils';

describe('request context helpers', () => {
   it('attaches a unique run id and matching trace id to a scheduled run', async () => {
      const result = await runScheduledJob('health-monitor', async () => {
         const context = getRequestContext();
         expect(context).toMatchObject({
            path: 'health-monitor',
            method: 'JOB',
         });
         expect(context?.runId).toMatch(/^job_/);
         expect(context?.traceId).toBe(context?.runId);
         return 'done';
      });

      expect(result).toBe('done');
   });

   it('gives each scheduled run a distinct run id', async () => {
      const runIds: string[] = [];

      await runScheduledJob('first', async () => {
         runIds.push(getRequestContext()!.runId!);
      });
      await runScheduledJob('second', async () => {
         runIds.push(getRequestContext()!.runId!);
      });

      expect(runIds[0]).not.toBe(runIds[1]);
   });

   it('keeps concurrent runs isolated', async () => {
      const seen: Record<string, string | undefined> = {};

      await Promise.all([
         runScheduledJob('slow', async () => {
            await new Promise(resolve => setTimeout(resolve, 15));
            seen.slow = getRequestContext()?.runId;
         }),
         runScheduledJob('fast', async () => {
            seen.fast = getRequestContext()?.runId;
         }),
      ]);

      expect(seen.slow).toBeDefined();
      expect(seen.fast).toBeDefined();
      expect(seen.slow).not.toBe(seen.fast);
   });

   it('builds correlation headers from the active context', () => {
      expect(correlationHeaders()).toEqual({});

      runWithRequestContext({ requestId: 'req-123' }, () => {
         expect(correlationHeaders()).toEqual({
            'X-Request-ID': 'req-123',
            'X-Trace-Id': 'req-123',
         });
      });
   });
});
