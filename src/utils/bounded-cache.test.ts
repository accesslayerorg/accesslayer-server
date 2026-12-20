import { BoundedCache } from './bounded-cache';

describe('BoundedCache', () => {
   it('evicts least recently used entries at capacity and reports metrics', () => {
      const cache = new BoundedCache<string, number>(2, 1000);
      cache.set('a', 1);
      cache.set('b', 2);
      cache.get('a');
      cache.set('c', 3);
      expect(cache.size).toBe(2);
      expect(cache.get('b')).toBeUndefined();
      expect(cache.get('a')).toBe(1);
      expect(cache.metrics().evictions).toBe(1);
   });
   it('expires entries', () => {
      let now = 0;
      const cache = new BoundedCache<string, number>(2, 10, () => now);
      cache.set('a', 1);
      now = 11;
      expect(cache.get('a')).toBeUndefined();
      expect(cache.metrics().misses).toBe(1);
   });
});
