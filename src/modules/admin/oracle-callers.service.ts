// src/modules/admin/oracle-callers.service.ts
// Data access and business logic for approved oracle callers (#1421).
//
// Complexity:
// - listOracleCallers:   O(limit) time & space (bounded by MAX_PAGE_SIZE)
// - addOracleCaller:     O(1) lookup + O(1) create + O(1) audit log
// - revokeOracleCaller:  O(1) lookup + O(1) update + O(1) audit log

import { prisma } from '../../utils/prisma.utils';
import { MAX_PAGE_SIZE } from '../../constants/pagination.constants';
import { createAuditEntry } from './audit-log.service';

export class OracleCallerAlreadyExistsError extends Error {
   constructor() {
      super('Address is already an approved caller');
      this.name = 'OracleCallerAlreadyExistsError';
   }
}

export class OracleCallerNotFoundError extends Error {
   constructor() {
      super('Oracle caller not found');
      this.name = 'OracleCallerNotFoundError';
   }
}

export interface OracleCallerDto {
   address: string;
   addedBy: string | null;
   status: string;
   createdAt: string;
}

export async function listOracleCallers(
   limit = MAX_PAGE_SIZE
): Promise<OracleCallerDto[]> {
   const safeLimit = Math.min(MAX_PAGE_SIZE, Math.max(1, Math.floor(limit)));
   const callers = await prisma.oracleCaller.findMany({
      orderBy: { createdAt: 'desc' },
      take: safeLimit,
   });

   return callers.map(c => ({
      address: c.address,
      addedBy: c.addedBy,
      status: c.status,
      createdAt: c.createdAt.toISOString(),
   }));
}

export async function addOracleCaller(
   address: string,
   adminId: string | undefined
): Promise<OracleCallerDto> {
   const existing = await prisma.oracleCaller.findUnique({
      where: { address },
   });
   if (existing) {
      throw new OracleCallerAlreadyExistsError();
   }

   // The add_approved_caller contract call is not submitted yet, so the
   // approval is recorded as pending and must not be read as on-chain.
   const caller = await prisma.oracleCaller.create({
      data: { address, addedBy: adminId },
   });

   await createAuditEntry({
      actorWallet: adminId || 'unknown',
      actionType: 'ORACLE_CALLER_ADDED',
      targetId: address,
      payload: { address, status: caller.status },
   });

   return {
      address: caller.address,
      addedBy: caller.addedBy,
      status: caller.status,
      createdAt: caller.createdAt.toISOString(),
   };
}

export async function revokeOracleCaller(
   address: string,
   adminId: string | undefined
): Promise<{ address: string; status: 'removing' }> {
   const existing = await prisma.oracleCaller.findUnique({
      where: { address },
   });
   if (!existing) {
      throw new OracleCallerNotFoundError();
   }

   // The remove_approved_caller contract call is not submitted yet, so the
   // caller is marked removing rather than deleted.
   await prisma.oracleCaller.update({
      where: { address },
      data: { status: 'removing' },
   });

   await createAuditEntry({
      actorWallet: adminId || 'unknown',
      actionType: 'ORACLE_CALLER_REMOVAL_REQUESTED',
      targetId: address,
      payload: { address, status: 'removing' },
   });

   return { address, status: 'removing' };
}
