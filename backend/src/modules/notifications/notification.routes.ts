import { Router, type Request, type Response } from 'express';
import { z } from 'zod';
import { authenticate, principal } from '../../middlewares/auth.js';
import { parse } from '../../middlewares/validate.js';
import { boolish } from '../complaints/complaint.schemas.js';
import { ok, pageMeta } from '../../utils/http.js';
import * as n from './notification.service.js';

const listSchema = z
  .object({
    unreadOnly: boolish.default(false),
    page: z.coerce.number().int().min(1).default(1),
    pageSize: z.coerce.number().int().min(1).max(100).default(20),
  })
  .strict();

export const notificationsRouter = Router();
notificationsRouter.use(authenticate);
notificationsRouter.get('/', async (req: Request, res: Response) => {
  const q = parse(listSchema, req.query);
  const { items, total } = await n.listNotifications(principal(req).userId, q);
  ok(res, items, 200, pageMeta(q.page, q.pageSize, total));
});
notificationsRouter.get('/unread-count', async (req: Request, res: Response) =>
  ok(res, { unread: await n.unreadCount(principal(req).userId) }),
);
notificationsRouter.patch('/read-all', async (req: Request, res: Response) =>
  ok(res, await n.markAllRead(principal(req).userId)),
);
notificationsRouter.patch('/:id/read', async (req: Request, res: Response) =>
  ok(res, await n.markRead(principal(req).userId, parse(z.string().uuid(), req.params.id))),
);
