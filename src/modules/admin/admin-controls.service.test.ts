// src/modules/admin/admin-controls.service.test.ts
jest.mock('../../utils/prisma.utils', () => ({
   prisma: {
      vestingSchedule: { create: jest.fn() },
      creatorProfile: {
         findUnique: jest.fn(),
         findFirst: jest.fn(),
         update: jest.fn(),
      },
      pauseProposal: {
         create: jest.fn(),
         findFirst: jest.fn(),
         update: jest.fn(),
      },
      activity: { create: jest.fn().mockResolvedValue({}) },
   },
}));

jest.mock('../../utils/logger.utils', () => ({
   logger: { info: jest.fn(), warn: jest.fn(), error: jest.fn() },
}));

jest.mock('../vesting/vesting.service', () => ({
   invalidateKeyVestingCache: jest.fn().mockResolvedValue(undefined),
}));

jest.mock('./audit-log.service', () => ({
   createAuditEntry: jest.fn().mockResolvedValue(undefined),
}));

import { prisma } from '../../utils/prisma.utils';
import { createAuditEntry } from './audit-log.service';
import {
   AdminControlConflictError,
   AdminControlForbiddenError,
   approveKeyPause,
   createVestingSchedule,
   proposeKeyPause,
   setKeySupplyCap,
   updateKeyCircuitBreaker,
} from './admin-controls.service';

describe('admin-controls.service (#1421)', () => {
   beforeEach(() => {
      jest.clearAllMocks();
   });

   it('creates vesting schedule and records audit log', async () => {
      (prisma.vestingSchedule.create as jest.Mock).mockResolvedValueOnce({
         id: 'vs-1',
         keyId: 'k1',
         wallet: `G${'A'.repeat(55)}`,
         totalKeys: 100,
         claimedKeys: 0,
         startLedger: 10,
         endLedger: 1555210,
      });

      const res = await createVestingSchedule(
         {
            keyId: 'k1',
            beneficiary: `G${'A'.repeat(55)}`,
            totalKeys: 100,
            startLedger: 10,
         },
         'admin-1'
      );

      expect(res.totalKeys).toBe(100);
      expect(createAuditEntry).toHaveBeenCalledWith(
         expect.objectContaining({
            actorWallet: 'admin-1',
            actionType: 'VESTING_SCHEDULE_CREATED',
         })
      );
   });

   it('rejects supply cap below circulating supply', async () => {
      (prisma.creatorProfile.findUnique as jest.Mock).mockResolvedValueOnce({
         id: 'k1',
         supplyCap: 100,
         circulatingSupply: 50,
      });

      await expect(setKeySupplyCap('k1', 40, 'creator-1')).rejects.toThrow(
         AdminControlConflictError
      );
   });

   it('enforces two-admin separation on pause approval and audits both steps', async () => {
      (prisma.creatorProfile.findFirst as jest.Mock).mockResolvedValue({
         id: 'k1',
      });
      (prisma.pauseProposal.create as jest.Mock).mockResolvedValueOnce({
         proposalId: 'pause-k1-1',
      });

      await proposeKeyPause('k1', 'admin-1');
      expect(createAuditEntry).toHaveBeenCalledWith(
         expect.objectContaining({ actionType: 'TRADING_PAUSE_PROPOSED' })
      );

      (prisma.pauseProposal.findFirst as jest.Mock).mockResolvedValueOnce({
         id: 'p1',
         proposalId: 'pause-k1-1',
         proposerWallet: 'admin-1',
      });
      await expect(approveKeyPause('k1', 'admin-1')).rejects.toThrow(
         AdminControlForbiddenError
      );

      (prisma.pauseProposal.findFirst as jest.Mock).mockResolvedValueOnce({
         id: 'p1',
         proposalId: 'pause-k1-1',
         proposerWallet: 'admin-1',
      });
      (prisma.pauseProposal.update as jest.Mock).mockResolvedValueOnce({});
      (prisma.creatorProfile.update as jest.Mock).mockResolvedValueOnce({});

      const approved = await approveKeyPause('k1', 'admin-2');
      expect(approved.isTradingPaused).toBe(true);
      expect(createAuditEntry).toHaveBeenCalledWith(
         expect.objectContaining({ actionType: 'TRADING_PAUSE_APPROVED' })
      );
   });

   it('updates circuit breaker threshold and audits old/new values', async () => {
      (prisma.creatorProfile.findFirst as jest.Mock).mockResolvedValueOnce({
         id: 'k1',
         circuitBreakerThreshold: 3000,
      });
      (prisma.creatorProfile.update as jest.Mock).mockResolvedValueOnce({
         circuitBreakerThreshold: 2500,
      });

      const res = await updateKeyCircuitBreaker('k1', 2500, 'admin-1');
      expect(res).toEqual({
         keyId: 'k1',
         circuitBreakerThreshold: 2500,
         previousThresholdBps: 3000,
      });
      expect(createAuditEntry).toHaveBeenCalledWith(
         expect.objectContaining({
            actionType: 'CIRCUIT_BREAKER_THRESHOLD_UPDATED',
            payload: {
               keyId: 'k1',
               oldThresholdBps: 3000,
               newThresholdBps: 2500,
            },
         })
      );
   });
});
