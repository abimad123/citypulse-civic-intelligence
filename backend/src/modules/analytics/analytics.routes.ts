import { Router, type Request, type Response } from 'express';
import { z } from 'zod';
import { authenticate, principal, requireRole } from '../../middlewares/auth.js';
import { parse } from '../../middlewares/validate.js';
import { ok } from '../../utils/http.js';
import * as a from './analytics.service.js';

export const analyticsRouter = Router();
analyticsRouter.use(authenticate, requireRole('AUTHORITY', 'ADMIN'));
analyticsRouter.get('/wards', async (req: Request, res: Response) =>
  ok(res, await a.wardStats(principal(req))),
);
analyticsRouter.get('/categories', async (req: Request, res: Response) =>
  ok(res, await a.categoryStats(principal(req))),
);
analyticsRouter.get('/sla', async (req: Request, res: Response) =>
  ok(res, await a.slaMetrics(principal(req))),
);
analyticsRouter.get('/evaluation-export', async (req: Request, res: Response) => {
  const { format } = parse(z.object({ format: z.enum(['json', 'csv']).default('json') }).strict(), req.query);
  const rows = await a.evaluationExport(principal(req));
  if (format === 'csv') {
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="citypulse-evaluation-export.csv"');
    res.send(a.toCsv(rows));
    return;
  }
  ok(res, rows, 200, { count: rows.length, note: 'Human-approved values are not independent ground truth.' });
});
