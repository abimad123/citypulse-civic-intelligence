import { z } from 'zod';
import { AppError } from '../../utils/errors.js';

export const passwordSchema = z
  .string()
  .min(8, 'Password must be at least 8 characters')
  .max(128)
  .regex(/[A-Za-z]/, 'Password must contain a letter')
  .regex(/[0-9]/, 'Password must contain a digit');

export const staffCreateSchema = z.object({
  name: z.string().trim().min(2).max(100),
  email: z.string().trim().toLowerCase().email().max(254),
  password: passwordSchema,
  role: z.enum(['AUTHORITY', 'WORKER', 'ADMIN']),
  municipalityId: z.string().uuid().optional(),
  departmentId: z.string().uuid().optional(),
  wardId: z.string().uuid().optional(),
  phone: z.string().trim().regex(/^[6-9]\d{9}$/, 'Indian 10-digit mobile number expected').optional(),
}).strict().superRefine((v, ctx) => {
  if (v.role !== 'ADMIN' && !v.municipalityId) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['municipalityId'], message: 'Municipality is required for Authority and Worker accounts' });
  }
  if (v.role === 'WORKER' && !v.departmentId) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['departmentId'], message: 'Department is required for Authority and Worker accounts' });
  }
  if (v.role === 'WORKER' && !v.wardId) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['wardId'], message: 'Ward is required for Authority and Worker accounts' });
  }
  if (v.role === 'ADMIN' && (v.departmentId || v.wardId) && !v.municipalityId) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['municipalityId'], message: 'Municipality is required when assigning an Admin scope' });
  }
});

export const registerSchema = z
  .object({
    name: z.string().trim().min(2).max(100),
    email: z.string().trim().toLowerCase().email().max(254),
    password: passwordSchema,
    ward: z.string().trim().max(100).optional(),
    phone: z
      .string()
      .trim()
      .regex(/^[6-9]\d{9}$/, 'Indian 10-digit mobile number expected')
      .optional(),
  })
  .strict();

export const loginSchema = z
  .object({
    email: z.string().trim().toLowerCase().email().max(254),
    password: z.string().min(1).max(128),
  })
  .strict();

export const refreshSchema = z.object({ refreshToken: z.string().min(20).max(512) }).strict();
export const logoutSchema = z
  .object({ refreshToken: z.string().min(20).max(512).optional(), allSessions: z.boolean().optional() })
  .strict();

export const forgotPasswordSchema = z.object({
  email: z.string().trim().toLowerCase().email().max(254),
}).strict();

export const resetPasswordSchema = z.object({
  email: z.string().trim().toLowerCase().email().max(254),
  otp: z.string().regex(/^\d{6}$/, 'OTP must be 6 digits'),
  newPassword: passwordSchema,
}).strict();

export const registerInitiateSchema = z.object({
  fullName: z.string().trim().min(2).max(100),
  email: z.string().trim().toLowerCase().email().max(254),
  password: passwordSchema,
  phone: z.string().trim().regex(/^[6-9]\d{9}$/, 'Indian 10-digit mobile number expected').transform((v) => `+91${v}`),
  pincode: z.string().regex(/^[1-9][0-9]{5}$/, 'Enter a valid 6-digit Indian pincode'),
  latitude: z.number().min(-90).max(90).optional(),
  longitude: z.number().min(-180).max(180).optional(),
  dpdpConsent: z.literal(true),
}).strict().refine((v) => (v.latitude === undefined) === (v.longitude === undefined), {
  message: 'Latitude and longitude must be provided together',
  path: ['latitude'],
});

export const registerVerifySchema = z.object({
  email: z.string().trim().toLowerCase().email().max(254),
  otp: z.string().regex(/^\d{6}$/, 'OTP must be 6 digits'),
}).strict();

export function parseRegisterInitiate(input: unknown): z.infer<typeof registerInitiateSchema> {
  if (!input || typeof input !== 'object' || (input as { dpdpConsent?: unknown }).dpdpConsent !== true) {
    throw new AppError(400, 'DPDP_CONSENT_REQUIRED', 'DPDP Act 2023 consent is required');
  }
  const result = registerInitiateSchema.safeParse(input);
  if (!result.success) {
    throw new AppError(400, 'VALIDATION_ERROR', 'Request validation failed', result.error.issues.map((i) => ({ path: i.path.join('.'), message: i.message })));
  }
  return result.data;
}
