import { Router, type Request, type Response } from 'express';
import { z } from 'zod';
import { authenticate, principal, requireRole } from '../../middlewares/auth.js';
import { parse } from '../../middlewares/validate.js';
import { created, ok, pageMeta } from '../../utils/http.js';
import { workerVisibleToSubject } from '../access/access.policy.js';
import { accessSubject } from '../access/access.service.js';
import * as a from './admin.service.js';

const id = (req: Request, key = 'id') => parse(z.string().uuid(), req.params[key]);
const muniQuery = z.object({ municipalityId: z.string().uuid().optional() }).strict();

export const adminRouter = Router();

// Reference listings are readable by staff; everything else is ADMIN-only.
adminRouter.use(authenticate);
adminRouter.get('/municipalities', requireRole('ADMIN', 'AUTHORITY'), async (_req: Request, res: Response) =>
  ok(res, await a.listMunicipalities()),
);
adminRouter.get('/departments', requireRole('ADMIN', 'AUTHORITY'), async (req: Request, res: Response) =>
  ok(res, await a.listDepartments(parse(muniQuery, req.query).municipalityId)),
);
adminRouter.get('/wards', requireRole('ADMIN', 'AUTHORITY'), async (req: Request, res: Response) =>
  ok(res, await a.listWards(parse(muniQuery, req.query).municipalityId)),
);
adminRouter.get('/workers', requireRole('ADMIN', 'AUTHORITY'), async (req: Request, res: Response) => {
  const p = principal(req);
  const { items } = await a.listUsers({ role: 'WORKER', page: 1, pageSize: 100 });
  const active = items.filter((w) => w.status === 'ACTIVE');
  if (p.role === 'ADMIN') return ok(res, active);
  const subject = await accessSubject(p);
  return ok(
    res,
    active.filter((w) => workerVisibleToSubject(subject, w.jurisdictions)),
  );
});

adminRouter.use(requireRole('ADMIN'));
adminRouter.get('/users', async (req: Request, res: Response) => {
  const q = parse(a.listUsersSchema, req.query);
  const { items, total } = await a.listUsers(q);
  ok(res, items, 200, pageMeta(q.page, q.pageSize, total));
});
adminRouter.post('/users', async (req: Request, res: Response) =>
  created(res, await a.provisionUser(parse(a.provisionUserSchema, req.body))),
);
adminRouter.patch('/users/:id/status', async (req: Request, res: Response) =>
  ok(res, await a.setUserStatus(principal(req).userId, id(req), parse(a.userStatusSchema, req.body).status)),
);
adminRouter.post('/staff-assignments', async (req: Request, res: Response) =>
  created(res, await a.addStaffAssignment(parse(a.staffAssignmentSchema, req.body))),
);
adminRouter.delete('/staff-assignments/:id', async (req: Request, res: Response) =>
  ok(res, await a.deactivateStaffAssignment(id(req))),
);
adminRouter.post('/municipalities', async (req: Request, res: Response) =>
  created(res, await a.createMunicipality(parse(a.municipalitySchema, req.body))),
);
adminRouter.post('/departments', async (req: Request, res: Response) =>
  created(res, await a.createDepartment(parse(a.departmentSchema, req.body))),
);
adminRouter.patch('/departments/:id', async (req: Request, res: Response) =>
  ok(res, await a.updateDepartment(id(req), parse(a.departmentUpdateSchema, req.body))),
);
adminRouter.post('/wards', async (req: Request, res: Response) =>
  created(res, await a.createWard(parse(a.wardSchema, req.body))),
);
adminRouter.patch('/wards/:id', async (req: Request, res: Response) =>
  ok(res, await a.updateWard(id(req), parse(a.wardUpdateSchema, req.body))),
);
adminRouter.get('/routing-rules', async (_req: Request, res: Response) =>
  ok(res, await a.listRoutingRules()),
);
adminRouter.post('/routing-rules', async (req: Request, res: Response) =>
  created(res, await a.createRoutingRule(parse(a.routingRuleSchema, req.body))),
);
adminRouter.get('/priority-policies', async (_req: Request, res: Response) =>
  ok(res, await a.listPriorityPolicies()),
);
adminRouter.post('/priority-policies', async (req: Request, res: Response) =>
  created(res, await a.createPriorityPolicy(parse(a.priorityPolicySchema, req.body))),
);
adminRouter.post('/priority-policies/:id/activate', async (req: Request, res: Response) =>
  ok(res, await a.activatePriorityPolicy(id(req))),
);
adminRouter.get('/sla-policies', async (_req: Request, res: Response) => ok(res, await a.listSlaPolicies()));
adminRouter.post('/sla-policies', async (req: Request, res: Response) =>
  created(res, await a.createSlaPolicy(parse(a.slaPolicySchema, req.body))),
);
adminRouter.post('/sla-policies/:id/activate', async (req: Request, res: Response) =>
  ok(res, await a.activateSlaPolicy(id(req))),
);
