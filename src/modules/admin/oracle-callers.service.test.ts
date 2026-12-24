// src/modules/admin/oracle-callers.service.test.ts
jest.mock('../../utils/prisma.utils', () => ({
   prisma: {
      oracleCaller: {
         findMany: jest.fn(),
         findUnique: jest.fn(),
         create: jest.fn(),
         update: jest.fn(),
      },
   },
}));

jest.mock('./audit-log.service', () => ({
   createAuditEntry: jest.fn().mockResolvedValue(undefined),
}));

import { prisma } from '../../utils/prisma.utils';
import { createAuditEntry } from './audit-log.service';
import {
   addOracleCaller,
   listOracleCallers,
   OracleCallerAlreadyExistsError,
   OracleCallerNotFoundError,
   revokeOracleCaller,
} from './oracle-callers.service';

const mockOracle = prisma.oracleCaller as unknown as {
   findMany: jest.Mock;
   findUnique: jest.Mock;
   create: jest.Mock;
   update: jest.Mock;
};

describe('oracle-callers.service (#1421)', () => {
   const addr = `G${'C'.repeat(55)}`;

   beforeEach(() => {
      jest.clearAllMocks();
   });

   it('bounds listOracleCallers to MAX_PAGE_SIZE (100)', async () => {
      mockOracle.findMany.mockResolvedValueOnce([]);
      await listOracleCallers(500);
      expect(mockOracle.findMany).toHaveBeenCalledWith({
         orderBy: { createdAt: 'desc' },
         take: 100,
      });
   });

   it('creates a pending caller and writes an audit entry', async () => {
      const createdAt = new Date('2026-12-24T00:00:00Z');
      mockOracle.findUnique.mockResolvedValueOnce(null);
      mockOracle.create.mockResolvedValueOnce({
         address: addr,
         addedBy: 'admin-1',
         status: 'pending',
         createdAt,
      });

      const res = await addOracleCaller(addr, 'admin-1');
      expect(res.status).toBe('pending');
      expect(createAuditEntry).toHaveBeenCalledWith(
         expect.objectContaining({
            actorWallet: 'admin-1',
            actionType: 'ORACLE_CALLER_ADDED',
            targetId: addr,
         })
      );
   });

   it('throws OracleCallerAlreadyExistsError on duplicates', async () => {
      mockOracle.findUnique.mockResolvedValueOnce({ address: addr });
      await expect(addOracleCaller(addr, 'admin-1')).rejects.toThrow(
         OracleCallerAlreadyExistsError
      );
   });

   it('marks an existing caller removing and audits the revocation', async () => {
      mockOracle.findUnique.mockResolvedValueOnce({ address: addr });
      mockOracle.update.mockResolvedValueOnce({});

      const res = await revokeOracleCaller(addr, 'admin-1');
      expect(res).toEqual({ address: addr, status: 'removing' });
      expect(createAuditEntry).toHaveBeenCalledWith(
         expect.objectContaining({
            actorWallet: 'admin-1',
            actionType: 'ORACLE_CALLER_REMOVAL_REQUESTED',
            targetId: addr,
         })
      );
   });

   it('throws OracleCallerNotFoundError when revoking unknown address', async () => {
      mockOracle.findUnique.mockResolvedValueOnce(null);
      await expect(revokeOracleCaller(addr, 'admin-1')).rejects.toThrow(
         OracleCallerNotFoundError
      );
   });
});
