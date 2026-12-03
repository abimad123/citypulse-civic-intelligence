import { Router, type Request, type Response } from 'express';
import { z } from 'zod';
import { prisma } from '../../db/prisma.js';
import { verifyAccessToken } from '../auth/tokens.js';
import { parse } from '../../middlewares/validate.js';
import { storage } from '../../integrations/storage/index.js';
import { notFound, unauthenticated } from '../../utils/errors.js';
import { assertComplaintAccess } from '../access/access.service.js';
import { verifyMediaSignature } from './media.service.js';

/**
 * GET /media/:id/content
 * Authorised either by a short-lived signed URL (exp+sig, issued only inside responses to
 * users who may see the complaint) or by a Bearer token + resource-level access check.
 * Evidence is never exposed through unrestricted static URLs.
 */
export const mediaRouter = Router();
mediaRouter.get('/:id/content', async (req: Request, res: Response) => {
  const id = parse(z.string().uuid(), req.params.id);
  const { exp, sig } = req.query as { exp?: string; sig?: string };
  const media = await prisma.complaintMedia.findUnique({ where: { id } });
  if (!media) throw notFound('Media');
  if (!verifyMediaSignature(id, exp, sig)) {
    const header = req.headers.authorization;
    const claims = header?.startsWith('Bearer ') ? verifyAccessToken(header.slice(7)) : null;
    if (!claims) throw unauthenticated('Valid signature or Bearer token required');
    const user = await prisma.user.findUnique({ where: { id: claims.sub } });
    if (!user || user.status !== 'ACTIVE') throw unauthenticated();
    await assertComplaintAccess(
      { userId: user.id, role: user.role, name: user.name, email: user.email },
      media.complaintId,
      'view',
    );
  }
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
