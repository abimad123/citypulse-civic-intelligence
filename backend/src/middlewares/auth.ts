import type { RequestHandler } from 'express';
import type { UserRole } from '../generated/prisma/enums.js';
import { prisma } from '../db/prisma.js';
import { verifyAccessToken } from '../modules/auth/tokens.js';
import { forbidden, unauthenticated } from '../utils/errors.js';

/**
 * Verifies the Bearer access token and re-checks the account in the database on every
 * request, so suspensions and role changes take effect immediately (not at token expiry).
 */
export const authenticate: RequestHandler = async (req, _res, next) => {
  const header = req.headers.authorization;
  if (!header?.startsWith('Bearer ')) throw unauthenticated();
  const claims = verifyAccessToken(header.slice(7).trim());
  if (!claims) throw unauthenticated('Invalid or expired access token');
  const user = await prisma.user.findUnique({
    where: { id: claims.sub },
    select: { id: true, role: true, status: true, name: true, email: true },
  });
  if (!user) throw unauthenticated('Account no longer exists');
  if (user.status !== 'ACTIVE') throw forbidden('Account is not active');
  if (user.role !== claims.role) throw unauthenticated('Role changed; please sign in again');
  req.auth = { userId: user.id, role: user.role, name: user.name, email: user.email };
  next();
};

export function requireRole(...roles: UserRole[]): RequestHandler {
  return (req, _res, next) => {
    if (!req.auth) throw unauthenticated();
    if (!roles.includes(req.auth.role)) throw forbidden(`Requires role: ${roles.join(' or ')}`);
    next();
  };
}

export function principal(req: Parameters<RequestHandler>[0]) {
  if (!req.auth) throw unauthenticated();
  return req.auth;
}
