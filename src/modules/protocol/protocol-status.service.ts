// src/modules/protocol/protocol-status.service.ts
//
// Protocol status served from indexed contract events (#1483): the latest
// pause / unpause event (ProtocolPauseEvent) and the latest effective fee
// configuration (FeeConfigHistory). Nothing is defaulted: a field with no
// indexed source is `null` and listed in `unavailableFields`, and when no
// protocol event has been indexed at all the status is unavailable.

import { prisma } from '../../utils/prisma.utils';

export interface IndexedProtocolStatus {
   globalTradingPaused: boolean;
   /** When the current pause began, `null` when trading is not paused. */
   pausedAt: string | null;
   protocolFeeBps: number | null;
   treasuryAddress: string | null;
   lockupDurationSeconds: number | null;
   minInvestmentAmount: string | null;
   /** Ledger of the newest indexed event behind this response. */
   lastUpdatedLedger: number;
   /** Time of the newest indexed event behind this response. */
   lastUpdatedAt: string;
   /** Fields the indexer has no source for yet. */
   unavailableFields: string[];
}

/** Indexed events that decide the status; `null` before any exists. */
export async function getIndexedProtocolStatus(): Promise<IndexedProtocolStatus | null> {
   const [pause, fee] = await Promise.all([
      prisma.protocolPauseEvent.findFirst({
         orderBy: [{ ledger: 'desc' }, { eventIndex: 'desc' }],
      }),
      prisma.feeConfigHistory.findFirst({
         orderBy: [{ effectiveLedger: 'desc' }, { eventIndex: 'desc' }],
      }),
   ]);

   if (!pause && !fee) {
      return null;
   }

   const paused = pause?.kind === 'paused';
   const candidates: { ledger: number; at: Date }[] = [];
   if (pause) candidates.push({ ledger: pause.ledger, at: pause.occurredAt });
   if (fee)
      candidates.push({ ledger: fee.effectiveLedger, at: fee.effectiveAt });
   const newest = candidates.reduce((a, b) => (b.ledger > a.ledger ? b : a));

   return {
      globalTradingPaused: paused,
      pausedAt: paused && pause ? pause.occurredAt.toISOString() : null,
      protocolFeeBps: fee ? fee.protocolFeeBps : null,
      treasuryAddress: null,
      lockupDurationSeconds: null,
      minInvestmentAmount: null,
      lastUpdatedLedger: newest.ledger,
      lastUpdatedAt: newest.at.toISOString(),
      unavailableFields: [
         ...(fee ? [] : ['protocolFeeBps']),
         'treasuryAddress',
         'lockupDurationSeconds',
         'minInvestmentAmount',
      ],
   };
}
