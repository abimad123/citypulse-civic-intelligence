import { Router, type Request, type Response } from 'express';
import { prisma } from '../../db/prisma.js';
import { CATEGORY_LABELS, DURATION_LABELS, PRIORITY_LABELS, STAGE_LABELS } from '../../domain/labels.js';
import { TRANSITIONS } from '../../domain/lifecycle.js';
import { ok } from '../../utils/http.js';
import { env } from '../../config/env.js';

/** Public reference data so the frontend can stop hard-coding enums/wards. */
export const referenceRouter = Router();
referenceRouter.get('/taxonomy', async (_req: Request, res: Response) => {
  const municipalities = await prisma.municipality.findMany({
    where: { isActive: true },
    select: {
      id: true,
      code: true,
      name: true,
      state: true,
      district: true,
      centerLatitude: true,
      centerLongitude: true,
      serviceRadiusMetres: true,
      isDemoData: true,
      wards: {
        where: { isActive: true },
        select: {
          id: true,
          code: true,
          name: true,
          pincode: true,
          centerLatitude: true,
          centerLongitude: true,
        },
        orderBy: { name: 'asc' },
      },
      departments: {
        where: { isActive: true },
        select: { id: true, code: true, name: true },
        orderBy: { name: 'asc' },
      },
    },
  });
  const toList = (labels: Record<string, string>) =>
    Object.entries(labels).map(([code, label]) => ({ code, label }));
  ok(res, {
    categories: toList(CATEGORY_LABELS),
    priorities: toList(PRIORITY_LABELS),
    stages: toList(STAGE_LABELS),
    issueDurations: toList(DURATION_LABELS),
    lifecycle: TRANSITIONS.map((t) => ({ action: t.action, from: t.from, to: t.to, roles: t.roles })),
    municipalities,
    aiProvider: env.AI_PROVIDER,
    duplicateRadiusMetres: env.DUPLICATE_RADIUS_METRES,
  });
});
