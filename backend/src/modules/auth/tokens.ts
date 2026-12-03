import jwt from 'jsonwebtoken';
import { env } from '../../config/env.js';
import type { UserRole } from '../../generated/prisma/enums.js';
import { parseDurationMs } from '../../utils/duration.js';
import { randomToken, sha256Hex } from '../../utils/crypto.js';

const ISSUER = 'citypulse-backend';
const AUDIENCE = 'citypulse-api';
const ROLES: readonly UserRole[] = ['CITIZEN', 'AUTHORITY', 'WORKER', 'ADMIN'];

export interface AccessClaims {
  sub: string;
  role: UserRole;
}

export function signAccessToken(userId: string, role: UserRole): { token: string; expiresInSeconds: number } {
  const expiresInSeconds = Math.floor(parseDurationMs(env.JWT_ACCESS_EXPIRES_IN) / 1000);
  const token = jwt.sign({ role }, env.JWT_ACCESS_SECRET, {
    algorithm: 'HS256',
    subject: userId,
    issuer: ISSUER,
    audience: AUDIENCE,
    expiresIn: expiresInSeconds,
  });
  return { token, expiresInSeconds };
}

/** Returns claims or null; never throws on malformed/expired tokens. */
export function verifyAccessToken(token: string): AccessClaims | null {
  try {
    const decoded = jwt.verify(token, env.JWT_ACCESS_SECRET, {
      algorithms: ['HS256'],
      issuer: ISSUER,
      audience: AUDIENCE,
    });
    if (typeof decoded !== 'object' || typeof decoded.sub !== 'string') return null;
    const role = (decoded as { role?: unknown }).role;
    if (typeof role !== 'string' || !ROLES.includes(role as UserRole)) return null;
    return { sub: decoded.sub, role: role as UserRole };
  } catch {
    return null;
  }
}

/**
 * Refresh tokens are opaque random strings. Only an HMAC-SHA256 digest (keyed with
 * JWT_REFRESH_SECRET) is stored, so a database leak does not reveal usable tokens.
 */
export function newRefreshToken(): { token: string; hash: string; expiresAt: Date } {
  const token = randomToken(48);
  return {
    token,
    hash: hashRefreshToken(token),
    expiresAt: new Date(Date.now() + parseDurationMs(env.JWT_REFRESH_EXPIRES_IN)),
  };
}

export function hashRefreshToken(token: string): string {
  return sha256Hex(`${env.JWT_REFRESH_SECRET}:${token}`);
}
