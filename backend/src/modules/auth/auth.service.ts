import { randomInt, randomUUID } from 'node:crypto';
import { prisma } from '../../db/prisma.js';
import { Prisma } from '../../generated/prisma/client.js';
import type { User } from '../../generated/prisma/client.js';
import type { UserRole } from '../../generated/prisma/enums.js';
import { AppError, conflict, unauthenticated } from '../../utils/errors.js';
import { burnPasswordCheck, hashPassword, verifyPassword } from './password.js';
import { hashRefreshToken, newRefreshToken, signAccessToken } from './tokens.js';
import { toAuthUser, userWithProfile, type UserWithProfile } from '../users/user.mapper.js';
import { sendOtpEmail, sendPasswordResetEmail } from '../../integrations/email/email.service.js';
import { logger } from '../../utils/logger.js';
import { hasOtpAttemptsRemaining, hashOtp, isOtpExpired, nextOtpFailure, verifyOtp } from './password-reset-otp.js';
import type { z } from 'zod';
import type { registerInitiateSchema, staffCreateSchema } from './auth.schemas.js';
import type { AuthPrincipal } from '../../types/auth.js';

export interface ClientInfo {
  userAgent?: string | undefined;
  ipAddress?: string | undefined;
}

export interface SessionTokens {
  accessToken: string;
  tokenType: 'Bearer';
  expiresIn: number;
  refreshToken: string;
  refreshTokenExpiresAt: string;
}

type RegistrationInput = z.infer<typeof registerInitiateSchema>;
type StaffInput = z.infer<typeof staffCreateSchema>;

export async function listStaff(p: AuthPrincipal) {
  const grants = p.role === 'AUTHORITY'
    ? await prisma.staffAssignment.findMany({ where: { userId: p.userId, isActive: true }, select: { municipalityId: true, departmentId: true, wardId: true } })
    : [];
  const mids = [...new Set(grants.map((g) => g.municipalityId))];
  if (p.role === 'AUTHORITY' && !mids.length) throw new AppError(403, 'FORBIDDEN', 'No municipal staff scope is assigned to this account');
  const scope = p.role === 'ADMIN' ? undefined : mids;
  const where = {
    role: { in: ['AUTHORITY', 'WORKER', 'ADMIN'] as UserRole[] },
    ...(scope ? { staffAssignments: { some: { isActive: true, municipalityId: { in: scope } } } } : {}),
  };
  const [rows, municipalities] = await Promise.all([
    prisma.user.findMany({
      where,
      orderBy: [{ role: 'asc' }, { name: 'asc' }],
      include: {
        staffAssignments: {
          where: { isActive: true, ...(scope ? { municipalityId: { in: scope } } : {}) },
          include: { department: true, ward: true, municipality: true },
        },
      },
    }),
    prisma.municipality.findMany({
      where: { isActive: true, ...(scope ? { id: { in: scope } } : {}) },
      select: { id: true, name: true, state: true },
      orderBy: { name: 'asc' },
    }),
  ]);
  const midsForOptions = municipalities.map((m) => m.id);
  const [departments, wards] = await Promise.all([
    prisma.department.findMany({ where: { isActive: true, municipalityId: { in: midsForOptions } }, select: { id: true, name: true, municipalityId: true }, orderBy: { name: 'asc' } }),
    prisma.ward.findMany({ where: { isActive: true, municipalityId: { in: midsForOptions } }, select: { id: true, name: true, municipalityId: true }, orderBy: { name: 'asc' } }),
  ]);
  return {
    items: rows.map((u) => ({
      id: u.id,
      badgeId: u.badgeId,
      name: u.name,
      email: u.email,
      role: u.role,
      department: [...new Set(u.staffAssignments.map((a) => a.department?.name).filter(Boolean))].join(', ') || null,
      ward: [...new Set(u.staffAssignments.map((a) => a.ward?.name).filter(Boolean))].join(', ') || null,
      createdAt: u.createdAt.toISOString(),
    })),
    options: { municipalities, departments, wards },
  };
}

async function newStaffBadge(role: UserRole) {
  const prefix = role === 'AUTHORITY' ? 'MC-OFF' : role === 'WORKER' ? 'CREW' : 'ADM';
  for (let i = 0; i < 10; i++) {
    const badgeId = `${prefix}-${randomInt(10_000, 99_999)}`;
    const exists = await prisma.user.findUnique({ where: { badgeId }, select: { id: true } });
    if (!exists) return badgeId;
  }
  throw new AppError(503, 'SERVICE_UNAVAILABLE', 'Could not allocate a staff badge id, please retry');
}

export async function createStaff(p: AuthPrincipal, input: StaffInput) {
  if (input.role === 'ADMIN' && p.role !== 'ADMIN') {
    throw new AppError(403, 'FORBIDDEN', 'Only an Admin can provision another Admin account');
  }
  const grants = p.role === 'AUTHORITY'
    ? await prisma.staffAssignment.findMany({ where: { userId: p.userId, isActive: true }, select: { municipalityId: true, departmentId: true, wardId: true } })
    : [];
  const mids = [...new Set(grants.map((g) => g.municipalityId))];
  if (p.role === 'AUTHORITY' && !mids.length) throw new AppError(403, 'FORBIDDEN', 'No municipal staff scope is assigned to this account');
  const municipalityId = input.municipalityId ?? (p.role === 'AUTHORITY' ? mids[0] : undefined);
  if (p.role === 'AUTHORITY' && municipalityId && !mids.includes(municipalityId)) {
    throw new AppError(403, 'FORBIDDEN', 'You can only provision accounts in your assigned municipality');
  }
  if ((input.role === 'AUTHORITY' || input.role === 'WORKER') && !municipalityId) {
    throw new AppError(400, 'VALIDATION_ERROR', 'Municipality is required for Authority and Worker accounts');
  }
  const [department, ward] = await Promise.all([
    input.departmentId && municipalityId
      ? prisma.department.findFirst({ where: { id: input.departmentId, municipalityId, isActive: true } })
      : null,
    input.wardId && municipalityId
      ? prisma.ward.findFirst({ where: { id: input.wardId, municipalityId, isActive: true } })
      : null,
  ]);
  if (input.departmentId && !department) throw new AppError(400, 'VALIDATION_ERROR', 'Department does not belong to the selected municipality');
  if (input.wardId && !ward) throw new AppError(400, 'VALIDATION_ERROR', 'Ward does not belong to the selected municipality');
  if (input.role === 'WORKER' && (!department || !ward)) throw new AppError(400, 'VALIDATION_ERROR', 'Field workers require a department and ward');
  if (p.role === 'AUTHORITY' && department && ward && !grants.some((g) =>
    g.municipalityId === municipalityId &&
    (!g.departmentId || g.departmentId === department.id) &&
    (!g.wardId || g.wardId === ward.id)
  )) {
    throw new AppError(403, 'FORBIDDEN', 'Department or ward is outside your assigned scope');
  }
  const passwordHash = await hashPassword(input.password);
  const badgeId = await newStaffBadge(input.role);
  try {
    const user = await prisma.$transaction(async (tx) => {
      const created = await tx.user.create({
        data: {
          name: input.name,
          email: input.email,
          passwordHash,
          emailVerified: true,
          role: input.role,
          badgeId,
          ...(input.phone ? { phone: `+91${input.phone}` } : {}),
          ...(municipalityId ? {
            staffAssignments: {
              create: {
                municipalityId,
                departmentId: department?.id ?? null,
                wardId: ward?.id ?? null,
              },
            },
          } : {}),
        },
      });
      return created;
    });
    return {
      id: user.id,
      badgeId: user.badgeId,
      name: user.name,
      email: user.email,
      role: user.role,
      department: department?.name ?? null,
      ward: ward?.name ?? null,
      createdAt: user.createdAt.toISOString(),
    };
  } catch (err) {
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') {
      throw conflict('An account with this email or badge already exists');
    }
    throw err;
  }
}

async function issueSession(
  user: Pick<User, 'id' | 'role'>,
  client: ClientInfo,
  familyId: string = randomUUID(),
) {
  const access = signAccessToken(user.id, user.role);
  const refresh = newRefreshToken();
  const session = await prisma.refreshSession.create({
    data: {
      userId: user.id,
      familyId,
      tokenHash: refresh.hash,
      expiresAt: refresh.expiresAt,
      userAgent: client.userAgent?.slice(0, 255),
      ipAddress: client.ipAddress?.slice(0, 64),
    },
  });
  const tokens: SessionTokens = {
    accessToken: access.token,
    tokenType: 'Bearer',
    expiresIn: access.expiresInSeconds,
    refreshToken: refresh.token,
    refreshTokenExpiresAt: refresh.expiresAt.toISOString(),
  };
  return { tokens, sessionId: session.id };
}

async function generateCitizenBadge(): Promise<string> {
  for (let i = 0; i < 10; i++) {
    const badge = `CIT-${randomInt(10_000, 999_999)}`;
    const exists = await prisma.user.findUnique({ where: { badgeId: badge }, select: { id: true } });
    if (!exists) return badge;
  }
  throw new AppError(503, 'SERVICE_UNAVAILABLE', 'Could not allocate a badge id, please retry');
}

/** Public registration ALWAYS creates a CITIZEN; role is never taken from input or email. */
export async function registerCitizen(
  input: {
    name: string;
    email: string;
    password: string;
    ward?: string | undefined;
    phone?: string | undefined;
  },
  client: ClientInfo,
) {
  const existing = await prisma.user.findUnique({ where: { email: input.email }, select: { id: true } });
  if (existing) throw conflict('An account with this email already exists');
  const passwordHash = await hashPassword(input.password);
  const badgeId = await generateCitizenBadge();
  let user;
  try {
    user = await prisma.user.create({
      data: {
        name: input.name,
        email: input.email,
        passwordHash,
        emailVerified: true,
        role: 'CITIZEN',
        badgeId,
        phone: input.phone,
        preferences: { create: { ward: input.ward } },
      },
      ...userWithProfile,
    });
  } catch (err) {
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') {
      throw conflict('An account with this email already exists');
    }
    throw err;
  }
  const { tokens } = await issueSession(user, client);
  return { user: toAuthUser(user), tokens };
}

export async function initiateCitizenRegistration(input: RegistrationInput): Promise<void> {
  const existing = await prisma.user.findUnique({ where: { email: input.email }, select: { id: true } });
  if (existing) throw new AppError(409, 'EMAIL_ALREADY_REGISTERED', 'An account with this email already exists');

  const passwordHash = await hashPassword(input.password);
  const code = String(randomInt(100_000, 999_999));
  const dpdpConsentAt = new Date().toISOString();
  await prisma.registrationOtp.updateMany({
    where: { email: input.email, usedAt: null },
    data: { usedAt: new Date() },
  });
  const otp = await prisma.registrationOtp.create({
    data: {
      email: input.email,
      payloadJson: {
        fullName: input.fullName,
        passwordHash,
        phone: input.phone,
        pincode: input.pincode,
        ...(input.latitude !== undefined ? { latitude: input.latitude, longitude: input.longitude } : {}),
        dpdpConsentAt,
      },
      codeHash: hashOtp(code),
      expiresAt: new Date(Date.now() + 10 * 60_000),
    },
  });
  try {
    await sendOtpEmail({ to: input.email, code, expiresInMinutes: 10 }, 'registration');
  } catch (err) {
    await prisma.registrationOtp.update({ where: { id: otp.id }, data: { usedAt: new Date() } });
    logger.error({ err }, 'Could not deliver registration verification email');
    throw new AppError(503, 'SERVICE_UNAVAILABLE', 'Could not send verification email; please try again');
  }
}

export async function verifyCitizenRegistration(email: string, code: string, client: ClientInfo) {
  const otp = await prisma.registrationOtp.findFirst({
    where: { email, usedAt: null, expiresAt: { gt: new Date() } },
    orderBy: { createdAt: 'desc' },
  });
  if (!otp || isOtpExpired(otp.expiresAt)) {
    throw new AppError(400, 'INVALID_OR_EXPIRED_OTP', 'Invalid or expired verification code');
  }
  if (!hasOtpAttemptsRemaining(otp.attempts)) {
    await prisma.registrationOtp.updateMany({ where: { id: otp.id, usedAt: null }, data: { usedAt: new Date() } });
    throw new AppError(429, 'OTP_MAX_ATTEMPTS', 'Too many incorrect verification codes; request a new code');
  }
  if (!verifyOtp(code, otp.codeHash)) {
    const now = new Date();
    const failure = nextOtpFailure(otp.attempts);
    const updated = await prisma.registrationOtp.updateMany({
      where: { id: otp.id, usedAt: null, attempts: otp.attempts },
      data: { attempts: { increment: 1 }, ...(failure.exhausted ? { usedAt: now } : {}) },
    });
    if (updated.count === 1 && failure.exhausted) {
      throw new AppError(429, 'OTP_MAX_ATTEMPTS', 'Too many incorrect verification codes; request a new code');
    }
    throw new AppError(400, 'INVALID_OR_EXPIRED_OTP', 'Invalid or expired verification code');
  }

  const payload = otp.payloadJson as {
    fullName: string;
    passwordHash: string;
    phone: string;
    pincode: string;
    latitude?: number;
    longitude?: number;
    dpdpConsentAt: string;
  };
  const badgeId = await generateCitizenBadge();
  let user;
  try {
    user = await prisma.$transaction(async (tx) => {
      const claimed = await tx.registrationOtp.updateMany({
        where: { id: otp.id, usedAt: null, expiresAt: { gt: new Date() }, attempts: { lt: 5 } },
        data: { usedAt: new Date() },
      });
      if (claimed.count !== 1) throw new AppError(400, 'INVALID_OR_EXPIRED_OTP', 'Invalid or expired verification code');
      return tx.user.create({
        data: {
          name: payload.fullName,
          email,
          passwordHash: payload.passwordHash,
          emailVerified: true,
          role: 'CITIZEN',
          badgeId,
          phone: payload.phone,
          pincode: payload.pincode,
          signupLatitude: payload.latitude,
          signupLongitude: payload.longitude,
          dpdpConsentAt: new Date(payload.dpdpConsentAt),
          preferences: { create: { pincode: payload.pincode } },
        },
        ...userWithProfile,
      });
    });
  } catch (err) {
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') {
      await prisma.registrationOtp.updateMany({ where: { id: otp.id, usedAt: null }, data: { usedAt: new Date() } });
      throw new AppError(409, 'EMAIL_ALREADY_REGISTERED', 'An account with this email already exists');
    }
    throw err;
  }
  const { tokens } = await issueSession(user, client);
  return { user: toAuthUser(user as UserWithProfile), tokens };
}

export async function login(email: string, password: string, client: ClientInfo) {
  const user = await prisma.user.findUnique({ where: { email }, ...userWithProfile });
  if (!user) {
    await burnPasswordCheck(password);
    throw unauthenticated('Invalid email or password');
  }
  const valid = await verifyPassword(password, user.passwordHash);
  if (!valid) throw unauthenticated('Invalid email or password');
  if (user.status !== 'ACTIVE') throw new AppError(403, 'FORBIDDEN', 'Account is not active');
  await prisma.user.update({ where: { id: user.id }, data: { lastLoginAt: new Date() } });
  const { tokens } = await issueSession(user, client);
  return { user: toAuthUser(user), tokens };
}

export async function requestPasswordReset(email: string): Promise<void> {
  const user = await prisma.user.findUnique({ where: { email }, select: { id: true, status: true } });
  if (!user || user.status !== 'ACTIVE') return;

  await prisma.passwordResetOtp.updateMany({ where: { userId: user.id, usedAt: null }, data: { usedAt: new Date() } });
  const code = String(randomInt(100_000, 999_999));
  const otp = await prisma.passwordResetOtp.create({
    data: { userId: user.id, codeHash: hashOtp(code), expiresAt: new Date(Date.now() + 10 * 60_000) },
  });
  try {
    await sendPasswordResetEmail({ to: email, code, expiresInMinutes: 10 });
  } catch (err) {
    await prisma.passwordResetOtp.update({ where: { id: otp.id }, data: { usedAt: new Date() } });
    logger.error({ err }, 'Could not deliver password reset email');
  }
}

export async function resetPassword(email: string, code: string, newPassword: string): Promise<void> {
  const user = await prisma.user.findUnique({ where: { email }, select: { id: true, status: true } });
  const otp = user?.status === 'ACTIVE'
    ? await prisma.passwordResetOtp.findFirst({
        where: { userId: user.id, usedAt: null, expiresAt: { gt: new Date() } },
        orderBy: { createdAt: 'desc' },
      })
    : null;
  if (!user || !otp || isOtpExpired(otp.expiresAt)) {
    throw new AppError(400, 'INVALID_OR_EXPIRED_OTP', 'Invalid or expired verification code');
  }
  if (!hasOtpAttemptsRemaining(otp.attempts)) {
    await prisma.passwordResetOtp.updateMany({ where: { id: otp.id, usedAt: null }, data: { usedAt: new Date() } });
    throw new AppError(429, 'OTP_MAX_ATTEMPTS', 'Too many incorrect verification codes; request a new code');
  }
  if (!verifyOtp(code, otp.codeHash)) {
    const now = new Date();
    const failure = nextOtpFailure(otp.attempts);
    const updated = await prisma.passwordResetOtp.updateMany({
      where: { id: otp.id, usedAt: null, attempts: otp.attempts },
      data: { attempts: { increment: 1 }, ...(failure.exhausted ? { usedAt: now } : {}) },
    });
    if (updated.count === 1 && failure.exhausted) {
      throw new AppError(429, 'OTP_MAX_ATTEMPTS', 'Too many incorrect verification codes; request a new code');
    }
    throw new AppError(400, 'INVALID_OR_EXPIRED_OTP', 'Invalid or expired verification code');
  }

  const passwordHash = await hashPassword(newPassword);
  const now = new Date();
  await prisma.$transaction(async (tx) => {
    const claimed = await tx.passwordResetOtp.updateMany({
      where: { id: otp.id, userId: user.id, usedAt: null, expiresAt: { gt: now }, attempts: { lt: 5 } },
      data: { usedAt: now },
    });
    if (claimed.count !== 1) throw new AppError(400, 'INVALID_OR_EXPIRED_OTP', 'Invalid or expired verification code');
    await tx.user.update({ where: { id: user.id }, data: { passwordHash } });
    await tx.refreshSession.updateMany({
      where: { userId: user.id, revokedAt: null },
      data: { revokedAt: now, revokeReason: 'PASSWORD_RESET' },
    });
  });
}

/**
 * Rotating refresh: each refresh token is single-use. Presenting an already-rotated
 * (revoked) token is treated as theft and revokes the whole session family.
 */
export async function refresh(refreshToken: string, client: ClientInfo) {
  const hash = hashRefreshToken(refreshToken);
  const session = await prisma.refreshSession.findUnique({
    where: { tokenHash: hash },
    include: { user: true },
  });
  if (!session) throw unauthenticated('Invalid refresh token');
  if (session.revokedAt) {
    await prisma.refreshSession.updateMany({
      where: { familyId: session.familyId, revokedAt: null },
      data: { revokedAt: new Date(), revokeReason: 'REUSE_DETECTED' },
    });
    throw unauthenticated('Refresh token reuse detected; all sessions in this family were revoked');
  }
  if (session.expiresAt <= new Date()) throw unauthenticated('Refresh token expired');
  if (session.user.status !== 'ACTIVE') throw new AppError(403, 'FORBIDDEN', 'Account is not active');

  // Revoke-then-issue; the conditional update prevents two concurrent refreshes both succeeding.
  const revoked = await prisma.refreshSession.updateMany({
    where: { id: session.id, revokedAt: null },
    data: { revokedAt: new Date(), revokeReason: 'ROTATED' },
  });
  if (revoked.count !== 1) throw unauthenticated('Refresh token already used');
  const issued = await issueSession(session.user, client, session.familyId);
  await prisma.refreshSession.update({ where: { id: session.id }, data: { replacedById: issued.sessionId } });
  return issued.tokens;
}

export async function logout(userId: string, refreshToken?: string, allSessions = false) {
  if (allSessions) {
    await prisma.refreshSession.updateMany({
      where: { userId, revokedAt: null },
      data: { revokedAt: new Date(), revokeReason: 'LOGOUT_ALL' },
    });
    return;
  }
  if (refreshToken) {
    await prisma.refreshSession.updateMany({
      where: { userId, tokenHash: hashRefreshToken(refreshToken), revokedAt: null },
      data: { revokedAt: new Date(), revokeReason: 'LOGOUT' },
    });
  }
}
