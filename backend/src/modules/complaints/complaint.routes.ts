import { Router } from 'express';
import { authenticate, requireRole } from '../../middlewares/auth.js';
import { idempotent } from '../../middlewares/idempotency.js';
import { uploadFiles } from '../media/upload.middleware.js';
import { ok } from '../../utils/http.js';
import { parse } from '../../middlewares/validate.js';
import { z } from 'zod';
import { principal } from '../../middlewares/auth.js';
import { listTicketMessages, sendTicketMessage } from './message.service.js';
import * as c from './complaint.controller.js';

const STAFF = ['AUTHORITY', 'ADMIN'] as const;

export const complaintsRouter = Router();
complaintsRouter.use(authenticate);

complaintsRouter.post('/', requireRole('CITIZEN'), uploadFiles, idempotent, c.create);
complaintsRouter.get('/', c.list);
complaintsRouter.get('/duplicate-candidates', c.duplicateCandidates);
complaintsRouter.get('/:id', c.detail);
complaintsRouter.get('/:id/timeline', c.timeline);
complaintsRouter.get('/:id/messages', async (req, res) => ok(res, await listTicketMessages(principal(req), parse(z.string().uuid(), req.params.id))));
complaintsRouter.post('/:id/messages', async (req, res) => {
  const body = parse(z.object({ text: z.string().trim().min(1).max(2000) }).strict(), req.body);
  ok(res, await sendTicketMessage(principal(req), parse(z.string().uuid(), req.params.id), body.text), 201);
});
complaintsRouter.get('/:id/audit-events', requireRole(...STAFF), c.auditEvents);
complaintsRouter.post('/:id/media', requireRole('CITIZEN'), uploadFiles, idempotent, c.addMedia);

// Authority human-in-the-loop operations
complaintsRouter.patch('/:id/triage', requireRole(...STAFF), idempotent, c.hitlTriage);
complaintsRouter.post('/:id/triage/confirm', requireRole(...STAFF), idempotent, c.confirmTriage);
complaintsRouter.post('/:id/triage/override', requireRole(...STAFF), idempotent, c.overrideTriage);
complaintsRouter.post('/:id/department', requireRole(...STAFF), idempotent, c.changeDepartment);
complaintsRouter.post('/:id/dispatch', requireRole(...STAFF), idempotent, c.dispatch);
complaintsRouter.post('/:id/assign', requireRole(...STAFF), idempotent, c.assign);
complaintsRouter.post('/:id/transitions', requireRole(...STAFF), idempotent, c.transition);
complaintsRouter.post('/:id/verification-review', requireRole(...STAFF), idempotent, c.verificationReview);
complaintsRouter.post(
  '/:id/duplicate-candidates/:candidateId/review',
  requireRole(...STAFF),
  idempotent,
  c.duplicateReview,
);

// Citizen confirms or disputes the resolution
complaintsRouter.post('/:id/resolution-review', requireRole('CITIZEN'), idempotent, c.resolutionReview);
