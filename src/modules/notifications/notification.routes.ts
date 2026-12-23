// src/modules/notifications/notification.routes.ts
import { Router } from 'express';
import { requireJwtAuth } from '../../middlewares/jwt-auth.middleware';
import {
   httpListNotifications,
   httpMarkAllNotificationsRead,
} from './notification.controllers';

const notificationsRouter = Router();

notificationsRouter.get('/', requireJwtAuth, httpListNotifications);
notificationsRouter.post(
   '/read-all',
   requireJwtAuth,
   httpMarkAllNotificationsRead
);

export default notificationsRouter;
