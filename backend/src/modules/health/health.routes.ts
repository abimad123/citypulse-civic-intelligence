import { Router, type Request, type Response } from 'express';
import { prisma } from '../../db/prisma.js';
import { env } from '../../config/env.js';

export const healthRouter = Router();

/** Liveness: process is up (no dependencies checked). */
healthRouter.get('/health', (_req: Request, res: Response) => {
  res.json({
    success: true,
    data: { status: 'ok', uptimeSeconds: Math.round(process.uptime()), timestamp: new Date().toISOString() },
  });
});

/** Readiness: database reachable and PostGIS installed. */
healthRouter.get('/ready', async (_req: Request, res: Response) => {
  const checks: Record<string, string> = {};
  try {
    await prisma.$queryRaw`SELECT 1`;
    checks.database = 'ok';
    const r = await prisma.$queryRaw<{ v: string }[]>`SELECT postgis_lib_version() AS v`;
    checks.postgis = r[0]?.v ? 'ok' : 'missing';
  } catch {
    checks.database = checks.database ?? 'unavailable';
    checks.postgis = checks.postgis ?? 'unknown';
  }
  checks.aiProvider = env.AI_PROVIDER;
  checks.storage = env.STORAGE_PROVIDER;
  const ready = checks.database === 'ok' && checks.postgis === 'ok';
  res
    .status(ready ? 200 : 503)
    .json({ success: ready, data: { status: ready ? 'ready' : 'not_ready', checks } });
});
