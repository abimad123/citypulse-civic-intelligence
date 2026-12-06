import { Router, type Request, type Response } from 'express';
import { z } from 'zod';
import { prisma } from '../../db/prisma.js';
import { verifyAccessToken } from '../auth/tokens.js';
import { parse } from '../../middlewares/validate.js';
import { storage } from '../../integrations/storage/index.js';
import { notFound, unauthenticated } from '../../utils/errors.js';
import { assertComplaintAccess } from '../access/access.service.js';

/**
 * GET /media/:id/content
 * Requires a Bearer token plus current resource-level access. The URL signature is
 * retained for compatibility, but is not an authorization capability: links are not
 * transferable between citizens.
 */
export const mediaRouter = Router();
mediaRouter.get('/:id/content', async (req: Request, res: Response) => {
  const id = parse(z.string().uuid(), req.params.id);
  const media = await prisma.complaintMedia.findUnique({ where: { id } });
  if (!media) throw notFound('Media');
  const header = req.headers.authorization;
  const claims = header?.startsWith('Bearer ') ? verifyAccessToken(header.slice(7).trim()) : null;
  if (!claims) throw unauthenticated('Valid Bearer token required');
  const user = await prisma.user.findUnique({
    where: { id: claims.sub },
    select: { id: true, role: true, status: true, name: true, email: true },
  });
  if (!user || user.status !== 'ACTIVE' || user.role !== claims.role) throw unauthenticated();
  await assertComplaintAccess(
    { userId: user.id, role: user.role, name: user.name, email: user.email },
    media.complaintId,
    'view',
  );
  const stream = await storage()
    .getStream(media.storageKey)
    .catch(() => {
      throw notFound('Media content');
    });
  res.setHeader('Content-Type', media.mimeType);
  res.setHeader('Content-Length', String(media.sizeBytes));
  res.setHeader('Cache-Control', 'private, max-age=300');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Content-Disposition', 'inline');
  stream.pipe(res);
});
