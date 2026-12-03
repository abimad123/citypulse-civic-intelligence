import { Router, type Request, type Response } from 'express';
import { z } from 'zod';
import { authenticate, principal, requireRole } from '../../middlewares/auth.js';
import { idempotent } from '../../middlewares/idempotency.js';
import { parse } from '../../middlewares/validate.js';
import { ok, pageMeta } from '../../utils/http.js';
import { uploadFiles, type UploadedFiles } from '../media/upload.middleware.js';
import * as svc from './work-order.service.js';

const statuses = [
  'ASSIGNED',
  'ACCEPTED',
  'IN_PROGRESS',
  'SUBMITTED_FOR_VERIFICATION',
  'APPROVED',
  'REWORK_REQUIRED',
  'CANCELLED',
] as const;
const listSchema = z
  .object({
    status: z
      .preprocess((v) => (typeof v === 'string' ? v.split(',') : v), z.array(z.enum(statuses)))
      .optional(),
    page: z.coerce.number().int().min(1).default(1),
    pageSize: z.coerce.number().int().min(1).max(100).default(20),
  })
  .strict();
const progressSchema = z
  .object({
    note: z.string().trim().min(3).max(2000),
    photoKind: z.enum(['BEFORE', 'PROGRESS']).default('PROGRESS'),
  })
  .strict();
const verificationSchema = z.object({ notes: z.string().trim().min(3).max(2000) }).strict();
const idOf = (req: Request) => parse(z.string().uuid(), req.params.id);
const files = (req: Request) => req.files as UploadedFiles | undefined;

const controller = {
  list: async (req: Request, res: Response) => {
    const q = parse(listSchema, req.query);
    const { items, total } = await svc.listWorkOrders(principal(req), q);
    ok(res, items, 200, pageMeta(q.page, q.pageSize, total));
  },
  detail: async (req: Request, res: Response) => ok(res, await svc.getWorkOrder(principal(req), idOf(req))),
  accept: async (req: Request, res: Response) =>
    ok(res, await svc.acceptWorkOrder(principal(req), idOf(req))),
  start: async (req: Request, res: Response) => ok(res, await svc.startWorkOrder(principal(req), idOf(req))),
  progress: async (req: Request, res: Response) =>
    ok(
      res,
      await svc.addProgress(principal(req), idOf(req), parse(progressSchema, req.body ?? {}), files(req)),
    ),
  verification: async (req: Request, res: Response) =>
    ok(
      res,
      await svc.submitVerification(
        principal(req),
        idOf(req),
        parse(verificationSchema, req.body ?? {}),
        files(req),
      ),
    ),
};

export const workOrdersRouter = Router();
workOrdersRouter.use(authenticate);
workOrdersRouter.get('/', requireRole('WORKER', 'AUTHORITY', 'ADMIN'), controller.list);
workOrdersRouter.get('/:id', requireRole('WORKER', 'AUTHORITY', 'ADMIN'), controller.detail);
workOrdersRouter.post('/:id/accept', requireRole('WORKER'), idempotent, controller.accept);
workOrdersRouter.post('/:id/start', requireRole('WORKER'), idempotent, controller.start);
workOrdersRouter.post('/:id/progress', requireRole('WORKER'), uploadFiles, idempotent, controller.progress);
workOrdersRouter.post(
  '/:id/verification',
  requireRole('WORKER'),
  uploadFiles,
  idempotent,
  controller.verification,
);
