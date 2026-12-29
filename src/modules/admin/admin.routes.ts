// src/modules/admin/admin.routes.ts
// Wiring-only root router for admin endpoints (#1421).
// Database access, validation, and audit logging live in feature services,
// schemas, and sub-routers.

import { Router } from 'express';
import {
   httpUpdateCreatorMetadata,
   httpReplayIndexerEvents,
   httpSetKeyTradingPaused,
   httpUpdateProtocolFee,
   httpGetAuditLog,
} from './admin.controllers';
import {
   httpListReferralHolds,
   httpResolveReferralHold,
} from './referral-holds.controllers';
import { httpSyncKeyState } from './key-sync.controllers';
import {
   allowlistCsvUpload,
   httpImportKeyAllowlist,
} from './key-allowlist.controller';
import {
   httpCreateMultisigProposal,
   httpGetMultisigProposalQueue,
   httpGetMultisigProposalById,
   httpSignMultisigProposal,
   httpRejectMultisigProposal,
} from './multisig-proposal.controllers';
import {
   httpDeleteDlqEntry,
   httpListDlq,
   httpReplayDlqBatch,
   httpReplayDlqEntry,
} from './dlq.controllers';
import {
   httpEndImpersonation,
   httpStartImpersonation,
} from './impersonation.controllers';
import { adminGuard } from '../../middlewares/admin-guard.middleware';
import aclRouter from '../acl/acl.routes';
import { treasuryRouter } from '../treasury/treasury.routes';
import { adminFlagRouter } from '../flags/feature-flags.routes';
import { invalidateProtocolStatusCache } from '../protocol/protocol.routes';
import adminMonitoringRouter from './admin-monitoring.routes';
import oracleCallersRouter from './oracle-callers.routes';
import { createTimelockRouter } from './timelock.routes';
import adminControlsRouter from './admin-controls.routes';
import adminEmailsRouter from './admin-emails.routes';

const adminRouter = Router();

adminRouter.use(adminFlagRouter);

// ── Core admin actions ────────────────────────────────────────
adminRouter.patch('/creators/:id/metadata', httpUpdateCreatorMetadata);
adminRouter.post('/indexer/replay', adminGuard, httpReplayIndexerEvents);
adminRouter.post(
   '/keys/:keyId/allowlist/import',
   adminGuard,
   allowlistCsvUpload,
   httpImportKeyAllowlist
);
adminRouter.post('/keys/:keyId/pause', adminGuard, httpSetKeyTradingPaused);
adminRouter.post('/keys/:keyId/resume', adminGuard, httpSetKeyTradingPaused);
adminRouter.post('/keys/:keyId/sync', adminGuard, httpSyncKeyState);
adminRouter.patch('/protocol-fee', adminGuard, httpUpdateProtocolFee);
adminRouter.get('/audit-log', adminGuard, httpGetAuditLog);

// ── Indexer dead-letter queue (#1341) ─────────────────────────
adminRouter.get('/dlq', adminGuard, httpListDlq);
adminRouter.post('/dlq/replay', adminGuard, httpReplayDlqBatch);
adminRouter.post('/dlq/:id/replay', adminGuard, httpReplayDlqEntry);
adminRouter.delete('/dlq/:id', adminGuard, httpDeleteDlqEntry);

// ── Read-only impersonation (#1342) ───────────────────────────
adminRouter.post('/impersonate', adminGuard, httpStartImpersonation);
adminRouter.delete('/impersonate', adminGuard, httpEndImpersonation);

// ── Referral abuse review (#1241) ─────────────────────────────
adminRouter.get('/referral-holds', adminGuard, httpListReferralHolds);
adminRouter.patch('/referral-holds/:id', adminGuard, httpResolveReferralHold);

// ── Multisig proposals ────────────────────────────────────────
adminRouter.get('/proposals', adminGuard, httpGetMultisigProposalQueue);
adminRouter.post('/proposals', adminGuard, httpCreateMultisigProposal);
adminRouter.get('/proposals/:id', adminGuard, httpGetMultisigProposalById);
adminRouter.post('/proposals/:id/sign', adminGuard, httpSignMultisigProposal);
adminRouter.post('/proposals/:id/reject', adminGuard, httpRejectMultisigProposal);

// ── Grouped admin sub-routers (#1421) ─────────────────────────
adminRouter.use('/acl', aclRouter);
adminRouter.use(adminMonitoringRouter);
adminRouter.use(oracleCallersRouter);
adminRouter.use(
   createTimelockRouter({
      onProtocolFeeProposed: invalidateProtocolStatusCache,
   })
);
adminRouter.use(adminControlsRouter);
adminRouter.use(adminEmailsRouter);

// Platform treasury dashboard reads (#1181). Every treasury route is admin-only.
adminRouter.use('/treasury', adminGuard, treasuryRouter);

export default adminRouter;
