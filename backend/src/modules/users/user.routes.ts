import { Router, type Request, type Response } from 'express';
import { authenticate, principal } from '../../middlewares/auth.js';
import { parse } from '../../middlewares/validate.js';
import { ok } from '../../utils/http.js';
import * as users from './user.service.js';

// Thin controllers: validate -> service -> envelope.
const controller = {
  me: async (req: Request, res: Response) => ok(res, await users.getMe(principal(req).userId)),
  updateMe: async (req: Request, res: Response) =>
    ok(res, await users.updateMe(principal(req).userId, parse(users.updateMeSchema, req.body))),
  updatePreferences: async (req: Request, res: Response) =>
    ok(res, await users.updatePreferences(principal(req).userId, parse(users.preferencesSchema, req.body))),
  metrics: async (req: Request, res: Response) => ok(res, await users.myMetrics(principal(req))),
};

export const usersRouter = Router();
usersRouter.use(authenticate);
usersRouter.get('/me', controller.me);
usersRouter.patch('/me', controller.updateMe);
usersRouter.patch('/me/preferences', controller.updatePreferences);
usersRouter.get('/me/metrics', controller.metrics);
