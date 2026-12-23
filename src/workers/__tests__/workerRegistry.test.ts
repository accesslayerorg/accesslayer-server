import { WorkerRegistry } from '../workerRegistry';

describe('WorkerRegistry (#1410)', () => {
   it('isolates startup failures and stops running workers', async () => {
      const registry = new WorkerRegistry();
      let stopped = false;

      registry.register({
         name: 'failing-worker',
         start: async () => {
            throw new Error('boom');
         },
         stop: async () => {},
      });
      registry.register({
         name: 'healthy-worker',
         start: async () => {},
         stop: async () => {
            stopped = true;
         },
      });

      await registry.startAll();
      const statuses = registry.getStatus();
      expect(statuses.find(s => s.name === 'failing-worker')?.lastError).toBe(
         'boom'
      );
      expect(statuses.find(s => s.name === 'healthy-worker')?.running).toBe(
         true
      );

      await registry.stopAll(100);
      expect(stopped).toBe(true);
   });
});
