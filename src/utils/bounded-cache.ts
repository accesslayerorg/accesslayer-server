/** Small process-local LRU cache with fixed capacity and per-entry expiry. */
export class BoundedCache<K, V> {
   private readonly entries = new Map<K, { value: V; expiresAt: number }>();
   private hits = 0;
   private misses = 0;
   private evictions = 0;

   constructor(
      readonly maxSize: number,
      readonly ttlMs: number,
      private readonly now: () => number = () => Date.now(),
      private readonly onEvict?: (
         key: K,
         reason: 'ttl_expired' | 'capacity_overflow',
         sizeAfter: number
      ) => void
   ) {
      if (!Number.isInteger(maxSize) || maxSize < 1 || ttlMs < 1)
         throw new Error('Cache bounds must be positive');
   }
   get(key: K): V | undefined {
      const entry = this.entries.get(key);
      if (!entry || entry.expiresAt <= this.now()) {
         if (entry) {
            this.entries.delete(key);
            this.evictions++;
            this.onEvict?.(key, 'ttl_expired', this.entries.size);
         }
         this.misses++;
         return undefined;
      }
      this.entries.delete(key);
      this.entries.set(key, entry);
      this.hits++;
      return entry.value;
   }
   set(key: K, value: V, ttlMs: number = this.ttlMs): void {
      this.delete(key);
      while (this.entries.size >= this.maxSize) {
         const oldest = this.entries.keys().next().value;
         if (oldest === undefined) break;
         this.entries.delete(oldest);
         this.evictions++;
         this.onEvict?.(oldest, 'capacity_overflow', this.entries.size);
      }
      this.entries.set(key, { value, expiresAt: this.now() + ttlMs });
   }
   delete(key: K): void {
      this.entries.delete(key);
   }
   clear(): void {
      this.entries.clear();
   }
   get size(): number {
      return this.entries.size;
   }
   metrics(): {
      hits: number;
      misses: number;
      evictions: number;
      size: number;
      maxSize: number;
   } {
      return {
         hits: this.hits,
         misses: this.misses,
         evictions: this.evictions,
         size: this.size,
         maxSize: this.maxSize,
      };
   }
}
