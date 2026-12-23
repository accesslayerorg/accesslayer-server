export interface PriceObservation {
   keyId: string;
   spotPrice: number;
   twapPrice: number;
   oraclePrice?: number | null;
   ledger: number;
}

export interface PriceAnomalyRecord {
   keyId: string;
   type: 'TWAP_DEVIATION' | 'ORACLE_DEVIATION';
   deviationBps: number;
   startedAtLedger: number;
   resolvedAtLedger: number | null;
   alertSent: boolean;
}

export class ManipulationDetector {
   private readonly openAnomalies = new Map<string, PriceAnomalyRecord>();
   private readonly firstBreachLedger = new Map<string, number>();

   constructor(
      private readonly maxDeviationBps = 500,
      private readonly minDurationLedgers = 3
   ) {}

   evaluate(obs: PriceObservation): {
      anomaly: PriceAnomalyRecord | null;
      shouldAlert: boolean;
   } {
      const reference =
         obs.oraclePrice != null ? obs.oraclePrice : obs.twapPrice;
      const type =
         obs.oraclePrice != null ? 'ORACLE_DEVIATION' : 'TWAP_DEVIATION';
      const deviationBps =
         reference > 0
            ? Math.round(
                 (Math.abs(obs.spotPrice - reference) / reference) * 10_000
              )
            : 0;

      if (deviationBps <= this.maxDeviationBps) {
         this.firstBreachLedger.delete(obs.keyId);
         const existing = this.openAnomalies.get(obs.keyId);
         if (existing && existing.resolvedAtLedger === null) {
            existing.resolvedAtLedger = obs.ledger;
         }
         return { anomaly: existing ?? null, shouldAlert: false };
      }

      const start = this.firstBreachLedger.get(obs.keyId) ?? obs.ledger;
      this.firstBreachLedger.set(obs.keyId, start);
      if (obs.ledger - start < this.minDurationLedgers) {
         return { anomaly: null, shouldAlert: false };
      }

      const existing = this.openAnomalies.get(obs.keyId);
      if (existing && existing.resolvedAtLedger === null) {
         return { anomaly: existing, shouldAlert: false };
      }

      const created: PriceAnomalyRecord = {
         keyId: obs.keyId,
         type,
         deviationBps,
         startedAtLedger: obs.ledger,
         resolvedAtLedger: null,
         alertSent: true,
      };
      this.openAnomalies.set(obs.keyId, created);
      return { anomaly: created, shouldAlert: true };
   }
}
