import { Router } from 'express';
import { validateBody } from '../../middlewares/validate-body.middleware';
import { sendSuccess } from '../../utils/api-response.utils';
import { SubmitProposalVoteSchema } from './proposal-vote.schemas';
import { getProposalTally, submitProposalVote } from './proposal-vote.service';

const router = Router();

/**
 * POST /proposals/:id/vote
 *
 * Record a signed for/against/abstain vote weighted by the wallet's key
 * balance at the proposal's snapshot block. The signature authenticates the
 * wallet, so no JWT is needed. `:id` is the proposal's internal id.
 */
router.post(
   '/:id/vote',
   validateBody(SubmitProposalVoteSchema),
   async (req, res, next) => {
      try {
         sendSuccess(
            res,
            await submitProposalVote(String(req.params.id), req.body),
            201
         );
      } catch (error) {
         next(error);
      }
   }
);

/** GET /proposals/:id/tally — snapshot vote weights and quorum state. */
router.get('/:id/tally', async (req, res, next) => {
   try {
      sendSuccess(res, await getProposalTally(String(req.params.id)));
   } catch (error) {
      next(error);
   }
});

export default router;
