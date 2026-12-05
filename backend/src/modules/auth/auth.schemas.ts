import { z } from 'zod';

export const passwordSchema = z
  .string()
  .min(8, 'Password must be at least 8 characters')
  .max(128)
  .regex(/[A-Za-z]/, 'Password must contain a letter')
  .regex(/[0-9]/, 'Password must contain a digit');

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
