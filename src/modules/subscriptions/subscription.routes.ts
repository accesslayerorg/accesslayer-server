import { Router } from 'express';
import { requireJwtAuth } from '../../middlewares/jwt-auth.middleware';
import {
   httpCreateSubscription,
   httpGetSubscriptions,
   httpDeleteSubscription,
   httpStreamSubscription,
} from './subscription.controllers';

const subscriptionRouter = Router();

subscriptionRouter.post('/', requireJwtAuth, httpCreateSubscription);
subscriptionRouter.get('/', requireJwtAuth, httpGetSubscriptions);
subscriptionRouter.delete(
   '/:subscriptionId',
   requireJwtAuth,
   httpDeleteSubscription
);
subscriptionRouter.get(
   '/:subscriptionId/stream',
   requireJwtAuth,
   httpStreamSubscription
);

export default subscriptionRouter;
