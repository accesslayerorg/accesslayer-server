// src/modules/mentions/mentions.routes.ts
import { Router } from "express";
import { requireJwtAuth, AuthenticatedRequest } from "../../middlewares/jwt-auth.middleware";
import { mentionService } from "./mentions.service";

export const mentionsRouter = Router();

mentionsRouter.get("/me/mentions", requireJwtAuth, async (req: AuthenticatedRequest, res, next) => {
  try {
    const cursor = typeof req.query.cursor === "string" ? req.query.cursor : undefined;
    const limit = Number(req.query.limit) || 20;
    const result = await mentionService.listForUser(req.user!.userId!, cursor, limit);
    res.json(result);
  } catch (err) { next(err); }
});
