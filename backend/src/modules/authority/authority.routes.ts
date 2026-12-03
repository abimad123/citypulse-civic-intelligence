import { Router, type Request, type Response } from 'express';
import { authenticate, principal, requireRole } from '../../middlewares/auth.js';
import { parse } from '../../middlewares/validate.js';
import { ok, pageMeta } from '../../utils/http.js';
import { dashboard } from '../analytics/analytics.service.js';
import { listComplaints } from '../complaints/complaint.service.js';
import { listComplaintsSchema } from '../complaints/complaint.schemas.js';
import { authorityWorkersQuerySchema, listEligibleWorkers } from './authority.service.js';

export const authorityRouter = Router();
authorityRouter.use(authenticate, requireRole('AUTHORITY', 'ADMIN'));

authorityRouter.get('/dashboard', async (req: Request, res: Response) =>
  ok(res, await dashboard(principal(req))),
);

/** Complaints awaiting human triage review (SUBMITTED / AI_ANALYZED), most urgent first. */
authorityRouter.get('/triage-queue', async (req: Request, res: Response) => {
  const q = parse(listComplaintsSchema, { sort: 'priority', ...req.query });
  const { items, total } = await listComplaints(principal(req), {
    ...q,
    stage: ['SUBMITTED', 'AI_ANALYZED'],
  });
  ok(res, items, 200, pageMeta(q.page, q.pageSize, total));
});

/** Narrowly scoped operational discovery of active workers within the caller's jurisdiction. */
authorityRouter.get('/workers', async (req: Request, res: Response) => {
  const q = parse(authorityWorkersQuerySchema, req.query);
  ok(res, await listEligibleWorkers(principal(req), q));
});
