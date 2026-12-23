// src/jobs/governance-sync.job.ts
import { envConfig } from '../config';
import { logger } from '../utils/logger.utils';
import { closeDueProposals } from '../modules/governance/governance-proposals.service';

const MIN_INTERVAL_MS = 1_000;
const DEFAULT_INTERVAL_MINUTES = 5;

type GovernanceSyncResult = Awaited<ReturnType<typeof closeDueProposals>>;

let governanceTimer: ReturnType<typeof setInterval> | null = null;
let governanceInFlight: Promise<GovernanceSyncResult> | null = null;
let governanceStopping = false;

function resolveIntervalMs(rawMinutes: number | undefined): number {
   const minutes = rawMinutes ?? DEFAULT_INTERVAL_MINUTES;
   const rawMs = minutes * 60 * 1000;
   if (!Number.isFinite(rawMs) || rawMs <= 0) {
      logger.warn(
         { rawMinutes, fallbackMinutes: DEFAULT_INTERVAL_MINUTES },
         'Invalid governanceSync interval; falling back to minimum'
      );
      return MIN_INTERVAL_MS;
   }
   return Math.max(MIN_INTERVAL_MS, rawMs);
}

/**
 * Close every active proposal whose deadline has passed, computing the quorum
 * outcome (passed / failed / quorum_not_met) for each (#878).
 * Coalesces concurrent invocations so duplicate runs do not race settlement.
 */
export async function syncGovernanceProposals(): Promise<GovernanceSyncResult> {
   if (governanceInFlight) {
      logger.debug('governanceSync coalesced: cycle in flight');
      return governanceInFlight;
   }

   governanceInFlight = (async () => {
      const startedAt = Date.now();
      const { scanned, closed, outcomes } = await closeDueProposals();

      logger.info(
         { scanned, closed, outcomes, durationMs: Date.now() - startedAt },
         'governanceSync completed'
      );
      return { scanned, closed, outcomes };
   })().finally(() => {
      governanceInFlight = null;
   });

   return governanceInFlight;
}

export function startGovernanceSyncJob(): void {
   if (!envConfig.GOVERNANCE_SYNC_ENABLED) {
      logger.info('governanceSync job is disabled');
      return;
   }

   if (governanceTimer) {
      logger.warn('governanceSync job is already running');
      return;
   }

   governanceStopping = false;
   const intervalMinutes =
      envConfig.GOVERNANCE_SYNC_INTERVAL_MINUTES ?? DEFAULT_INTERVAL_MINUTES;
   const intervalMs = resolveIntervalMs(
      envConfig.GOVERNANCE_SYNC_INTERVAL_MINUTES
   );

   const run = async () => {
      if (governanceStopping) {
         return;
      }
      try {
         await syncGovernanceProposals();
      } catch (error) {
         logger.error({ err: error }, 'governanceSync failed');
      }
   };

   void run();
   governanceTimer = setInterval(() => {
      void run();
   }, intervalMs);

   if (
      typeof governanceTimer === 'object' &&
      governanceTimer !== null &&
      'unref' in governanceTimer
   ) {
      const timerWithRef = governanceTimer as { unref?: () => void };
      timerWithRef.unref?.();
   }

   logger.info({ intervalMinutes }, 'governanceSync job started');
}

export async function stopGovernanceSyncJob(drain = false): Promise<void> {
   governanceStopping = true;
   if (governanceTimer) {
      clearInterval(governanceTimer);
      governanceTimer = null;
      logger.info('governanceSync job stopped');
   }

   if (drain && governanceInFlight) {
      await governanceInFlight.catch(() => undefined);
   }
}

export interface ProposalResolvedEvent {
   proposal_id: string;
   status: 'passed' | 'failed';
   for_weight: number;
   against_weight: number;
   quorum_met: boolean;
   resolved_at: string;
}

/**
 * Evaluate proposal tally and quorum to produce a deterministic status transition
 * and ProposalResolved event payload (#1567).
 */
export function resolveProposalOutcome(
   proposalId: string,
   forWeight: number,
   againstWeight: number,
   quorumMet: boolean,
   now: Date = new Date()
): ProposalResolvedEvent {
   const status: 'passed' | 'failed' =
      quorumMet && forWeight > againstWeight ? 'passed' : 'failed';
   return {
      proposal_id: proposalId,
      status,
      for_weight: forWeight,
      against_weight: againstWeight,
      quorum_met: quorumMet,
      resolved_at: now.toISOString(),
   };
}
