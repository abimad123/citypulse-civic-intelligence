import { Router } from 'express';
import { z } from 'zod';
import { contactLimiter } from '../../middlewares/rateLimits.js';
import { parse } from '../../middlewares/validate.js';
import { sendContactInquiry } from '../../integrations/email/email.service.js';
import { ok } from '../../utils/http.js';

const inquirySchema = z.object({
  name: z.string().trim().min(1).max(100),
  email: z.string().trim().email().max(254),
  topic: z.enum(['portal-account', 'sla-escalation', 'privacy-request', 'municipal-onboarding']),
  ticketId: z.string().trim().max(40).optional(),
  message: z.string().trim().min(10).max(4000),
}).strict();

export const contactRouter = Router();
contactRouter.post('/', contactLimiter, async (req, res) => {
  const input = parse(inquirySchema, req.body);
  await sendContactInquiry(input);
  ok(res, { message: 'Thank you. Your inquiry has been received.' });
});
