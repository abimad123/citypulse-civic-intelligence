import type { UserRole } from '../generated/prisma/enums.js';

/** Authenticated principal attached to req.auth by the authenticate middleware. */
export interface AuthPrincipal {
  userId: string;
  role: UserRole;
  name: string;
  email: string;
}
