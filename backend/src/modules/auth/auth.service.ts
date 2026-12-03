import { randomInt, randomUUID } from 'node:crypto';
import { prisma } from '../../db/prisma.js';
import { Prisma } from '../../generated/prisma/client.js';
import type { User } from '../../generated/prisma/client.js';
import { AppError, conflict, unauthenticated } from '../../utils/errors.js';
import { burnPasswordCheck, hashPassword, verifyPassword } from './password.js';
import { hashRefreshToken, newRefreshToken, signAccessToken } from './tokens.js';
import { toAuthUser, userWithProfile } from '../users/user.mapper.js';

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
