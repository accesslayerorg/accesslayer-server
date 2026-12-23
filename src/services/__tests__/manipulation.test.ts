import { ManipulationDetector } from '../manipulation.service';

describe('ManipulationDetector (#1359)', () => {
   it('ignores brief spikes, opens one anomaly after sustained deviation, and resolves on recovery', () => {
      const detector = new ManipulationDetector(500, 3);

      // Brief spike (< 3 ledgers) ignored
      expect(
         detector.evaluate({
            keyId: 'k1',
            spotPrice: 120,
            twapPrice: 100,
            ledger: 10,
         }).anomaly
      ).toBeNull();

      // Sustained deviation (>= 3 ledgers) opens anomaly and alerts once
      const opened = detector.evaluate({
         keyId: 'k1',
         spotPrice: 120,
         twapPrice: 100,
         ledger: 13,
      });
      expect(opened.shouldAlert).toBe(true);
      expect(opened.anomaly?.type).toBe('TWAP_DEVIATION');

      const stillOpen = detector.evaluate({
         keyId: 'k1',
         spotPrice: 120,
         twapPrice: 100,
         ledger: 14,
      });
      expect(stillOpen.shouldAlert).toBe(false);

      // Recovery resolves anomaly
      const resolved = detector.evaluate({
         keyId: 'k1',
         spotPrice: 101,
         twapPrice: 100,
         ledger: 15,
      });
      expect(resolved.anomaly?.resolvedAtLedger).toBe(15);
   });
});
