// src/modules/admin/timelock.service.test.ts
jest.mock('../../utils/prisma.utils', () => ({
   prisma: {
      timelockProposal: {
         findMany: jest.fn(),
         create: jest.fn(),
      },
      governanceProposal: {
         findMany: jest.fn(),
         findFirst: jest.fn(),
         create: jest.fn(),
         update: jest.fn(),
         delete: jest.fn(),
      },
      activity: {
         create: jest.fn().mockResolvedValue({}),
      },
   },
}));

jest.mock('../../utils/logger.utils', () => ({
   logger: { info: jest.fn(), warn: jest.fn(), error: jest.fn() },
}));

jest.mock('./audit-log.service', () => ({
   createAuditEntry: jest.fn().mockResolvedValue(undefined),
}));

import { prisma } from '../../utils/prisma.utils';
import { createAuditEntry } from './audit-log.service';
import {
   cancelTimelockProposal,
   executeTimelockProposal,
   listPendingTimelockActions,
   listTimelockHistory,
   listTimelockProposals,
   proposeProtocolFeeUpdate,
   TimelockInvalidStateError,
   TimelockNotFoundError,
} from './timelock.service';

describe('timelock.service (#1421)', () => {
   beforeEach(() => {
      jest.clearAllMocks();
   });

   it('applies MAX_PAGE_SIZE bound to pending, history, and proposals queries', async () => {
      (prisma.timelockProposal.findMany as jest.Mock).mockResolvedValue([]);
      (prisma.governanceProposal.findMany as jest.Mock).mockResolvedValue([]);

      await listPendingTimelockActions(999);
      await listTimelockHistory(999);
      await listTimelockProposals(999);

      expect(prisma.timelockProposal.findMany).toHaveBeenNthCalledWith(
         1,
         expect.objectContaining({ take: 100 })
      );
      expect(prisma.timelockProposal.findMany).toHaveBeenNthCalledWith(
         2,
         expect.objectContaining({ take: 100 })
      );
      expect(prisma.governanceProposal.findMany).toHaveBeenCalledWith(
         expect.objectContaining({ take: 100 })
      );
   });

   it('audits protocol fee proposals', async () => {
      const future = new Date(Date.now() + 48 * 3600 * 1000);
      (prisma.timelockProposal.create as jest.Mock).mockResolvedValueOnce({
         proposalId: 'tl-fee-1',
         executionNotBefore: future,
      });

      const res = await proposeProtocolFeeUpdate(
         { feeBps: 250, treasuryAddress: `G${'A'.repeat(55)}` },
         'admin-1'
      );

      expect(res.proposalId).toBe('tl-fee-1');
      expect(createAuditEntry).toHaveBeenCalledWith(
         expect.objectContaining({
            actorWallet: 'admin-1',
            actionType: 'PROTOCOL_FEE_PROPOSED',
            targetId: 'tl-fee-1',
         })
      );
   });

   it('rejects early execution and audits valid execution/cancellation', async () => {
      (prisma.governanceProposal.findFirst as jest.Mock).mockResolvedValueOnce(
         null
      );
      await expect(
         executeTimelockProposal('missing', 'admin-1')
      ).rejects.toThrow(TimelockNotFoundError);

      (prisma.governanceProposal.findFirst as jest.Mock).mockResolvedValueOnce({
         proposalId: 'tl-1',
         status: 'active',
         expiresAt: new Date(Date.now() + 60_000),
      });
      await expect(
         executeTimelockProposal('tl-1', 'admin-1')
      ).rejects.toThrow(TimelockInvalidStateError);

      (prisma.governanceProposal.findFirst as jest.Mock).mockResolvedValueOnce({
         proposalId: 'tl-2',
         status: 'active',
         expiresAt: new Date(Date.now() - 1000),
      });
      (prisma.governanceProposal.update as jest.Mock).mockResolvedValueOnce({});
      const executed = await executeTimelockProposal('tl-2', 'admin-1');
      expect(executed).toEqual({ proposalId: 'tl-2', status: 'executed' });
      expect(createAuditEntry).toHaveBeenCalledWith(
         expect.objectContaining({ actionType: 'TIMELOCK_EXECUTED' })
      );

      (prisma.governanceProposal.findFirst as jest.Mock).mockResolvedValueOnce({
         proposalId: 'tl-3',
         status: 'active',
      });
      (prisma.governanceProposal.delete as jest.Mock).mockResolvedValueOnce({});
      const cancelled = await cancelTimelockProposal('tl-3', 'admin-1');
      expect(cancelled).toEqual({ proposalId: 'tl-3', status: 'cancelled' });
      expect(createAuditEntry).toHaveBeenCalledWith(
         expect.objectContaining({ actionType: 'TIMELOCK_CANCELLED' })
      );
   });
});
