import type { Request, Response } from 'express';
import { parse } from '../../middlewares/validate.js';
import { principal } from '../../middlewares/auth.js';
import { created, ok } from '../../utils/http.js';
import * as auth from './auth.service.js';
import { forgotPasswordSchema, loginSchema, logoutSchema, parseRegisterInitiate, refreshSchema, registerSchema, registerVerifySchema, resetPasswordSchema, staffCreateSchema } from './auth.schemas.js';
import { getMe } from '../users/user.service.js';
import { env } from '../../config/env.js';
import { AppError } from '../../utils/errors.js';
import * as users from '../users/user.service.js';

const client = (req: Request) => ({ userAgent: req.get('user-agent'), ipAddress: req.ip });

export async function register(req: Request, res: Response) {
  // Keep the old direct-create path for integration fixtures only. Runtime registrations
  // must use the email-verified initiate/verify flow before any active account is created.
  if (env.NODE_ENV !== 'test') {
    throw new AppError(410, 'OTP_REGISTRATION_REQUIRED', 'Use /auth/register/initiate and /auth/register/verify');
  }
  const input = parse(registerSchema, req.body);
  created(res, await auth.registerCitizen(input, client(req)));
}

export async function registerInitiate(req: Request, res: Response) {
  const input = parseRegisterInitiate(req.body);
  await auth.initiateCitizenRegistration(input);
  ok(res, { message: 'A 6-digit verification code has been sent to your email.' });
}

export async function registerVerify(req: Request, res: Response) {
  const input = parse(registerVerifySchema, req.body);
  ok(res, await auth.verifyCitizenRegistration(input.email, input.otp, client(req)));
}

export async function login(req: Request, res: Response) {
  const input = parse(loginSchema, req.body);
  ok(res, await auth.login(input.email, input.password, client(req)));
}

export async function forgotPassword(req: Request, res: Response) {
  const input = parse(forgotPasswordSchema, req.body);
  await auth.requestPasswordReset(input.email);
  ok(res, { message: 'If an account exists for that email, a 6-digit verification code has been sent.' });
}

export async function resetPassword(req: Request, res: Response) {
  const input = parse(resetPasswordSchema, req.body);
  await auth.resetPassword(input.email, input.otp, input.newPassword);
  ok(res, { message: 'Password reset successfully.' });
}

export async function refresh(req: Request, res: Response) {
  const input = parse(refreshSchema, req.body);
  ok(res, { tokens: await auth.refresh(input.refreshToken, client(req)) });
}

export async function logout(req: Request, res: Response) {
  const input = parse(logoutSchema, req.body ?? {});
  await auth.logout(principal(req).userId, input.refreshToken, input.allSessions);
  ok(res, { loggedOut: true });
}

export async function me(req: Request, res: Response) {
  ok(res, await getMe(principal(req).userId));
}

export async function updateProfile(req: Request, res: Response) {
  ok(res, await users.updateProfile(principal(req).userId, parse(users.profileSchema, req.body)));
}

export async function staffList(req: Request, res: Response) {
  ok(res, await auth.listStaff(principal(req)));
}

export async function staffCreate(req: Request, res: Response) {
  ok(res, await auth.createStaff(principal(req), parse(staffCreateSchema, req.body)));
}
