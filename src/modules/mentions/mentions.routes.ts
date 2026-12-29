// src/modules/mentions/mentions.routes.ts
// GET /me/mentions?cursor=&limit= : the signed-in user's unread mentions (#1244). Mounted at /me.

import { NextFunction, Request, Response, Router } from 'express';
import { z } from 'zod';
import {
   linkedUserIdOf,
   requireLinkedUser,
} from '../../middlewares/linked-user.middleware';
import { sendSuccess, sendValidationError } from '../../utils/api-response.utils';
import { CursorChecksumError } from '../../utils/cursor.utils';
import { InvalidMentionCursorError, listUnreadMentions } from './mention-list.service';

export const mentionsMeRouter = Router();

const MentionsQuerySchema = z.object({
   limit: z.coerce.number().int().min(1).max(100).default(20),
   cursor: z.string().min(1).optional(),
});

mentionsMeRouter.get(
   '/mentions',
   requireLinkedUser,
   async (req: Request, res: Response, next: NextFunction) => {
      const parsed = MentionsQuerySchema.safeParse(req.query);
      if (!parsed.success) {
         sendValidationError(
            res,
            'Invalid mentions query',
            parsed.error.issues.map(issue => ({
               field: issue.path.join('.'),
               message: issue.message,
            }))
         );
         return;
      }

      try {
         sendSuccess(
            res,
            await listUnreadMentions(
               linkedUserIdOf(req),
               parsed.data.limit,
               parsed.data.cursor
            )
         );
      } catch (error) {
         if (
            error instanceof CursorChecksumError ||
            error instanceof InvalidMentionCursorError
         ) {
            sendValidationError(res, 'Invalid cursor', [
               { field: 'cursor', message: 'Cursor is invalid or has been tampered with' },
            ]);
            return;
         }
         next(error);
      }
   }
);

export default mentionsMeRouter;
