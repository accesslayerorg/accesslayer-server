export interface ManagedWorker {
   name: string;
   enabled?: boolean;
   start: () => Promise<void>;
   stop: () => Promise<void>;
}

export interface WorkerStatus {
   name: string;
   running: boolean;
   lastRunAt: Date | null;
   lastError: string | null;
}

export class WorkerRegistry {
   private readonly workers = new Map<string, ManagedWorker>();
   private readonly statuses = new Map<string, WorkerStatus>();

   register(worker: ManagedWorker): void {
      if (this.workers.has(worker.name)) {
         throw new Error(`Worker already registered: ${worker.name}`);
      }
      this.workers.set(worker.name, worker);
      this.statuses.set(worker.name, {
         name: worker.name,
         running: false,
         lastRunAt: null,
         lastError: null,
      });
   }

   async startAll(): Promise<void> {
      for (const worker of this.workers.values()) {
         if (worker.enabled === false) continue;
         const st = this.statuses.get(worker.name)!;
         try {
            await worker.start();
            st.running = true;
            st.lastRunAt = new Date();
            st.lastError = null;
         } catch (err) {
            st.running = false;
            st.lastError = err instanceof Error ? err.message : String(err);
         }
      }
   }

   async stopAll(timeoutMs = 5_000): Promise<void> {
      const stops = Array.from(this.workers.values()).map(async worker => {
         const st = this.statuses.get(worker.name)!;
         if (!st.running) return;
         await Promise.race([
            worker.stop(),
            new Promise<void>(resolve => setTimeout(resolve, timeoutMs)),
         ]);
         st.running = false;
      });
      await Promise.all(stops);
   }

   getStatus(): WorkerStatus[] {
      return Array.from(this.statuses.values());
   }
}
