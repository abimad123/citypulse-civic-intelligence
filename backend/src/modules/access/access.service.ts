import { prisma } from '../../db/prisma.js';
import type { Prisma } from '../../generated/prisma/client.js';
import type { AuthPrincipal } from '../../types/auth.js';
import { forbidden, notFound } from '../../utils/errors.js';
import {
  canManageComplaint,
  canViewComplaint,
  type AccessSubject,
  type ComplaintScopeFacts,
  type Jurisdiction,
} from './access.policy.js';

export async function loadJurisdictions(userId: string): Promise<Jurisdiction[]> {
  const rows = await prisma.staffAssignment.findMany({
    where: { userId, isActive: true },
    select: { municipalityId: true, departmentId: true, wardId: true },
  });
  return rows;
}

export async function accessSubject(p: AuthPrincipal): Promise<AccessSubject> {
  const jurisdictions =
    p.role === 'AUTHORITY' || p.role === 'WORKER' ? await loadJurisdictions(p.userId) : [];
  return { userId: p.userId, role: p.role, jurisdictions };
}

/** Prisma `where` restricting complaint queries to what the subject may see. */
export function complaintScopeWhere(s: AccessSubject): Prisma.ComplaintWhereInput {
  switch (s.role) {
    case 'ADMIN':
      return {};
    case 'CITIZEN':
      return { reporterId: s.userId };
    case 'WORKER':
      return { workOrders: { some: { workerId: s.userId, status: { not: 'CANCELLED' } } } };
    case 'AUTHORITY':
      if (s.jurisdictions.length === 0) return { id: { in: [] } };
      return {
        OR: s.jurisdictions.map((j) => ({
          municipalityId: j.municipalityId,
          ...(j.departmentId ? { departmentId: j.departmentId } : {}),
          ...(j.wardId ? { wardId: j.wardId } : {}),
        })),
      };
    default:
      return { id: { in: [] } };
  }
}

export async function complaintFacts(complaintId: string): Promise<ComplaintScopeFacts | null> {
  const c = await prisma.complaint.findUnique({
    where: { id: complaintId },
    select: {
      reporterId: true,
      municipalityId: true,
      departmentId: true,
      wardId: true,
      workOrders: { where: { status: { not: 'CANCELLED' } }, select: { workerId: true } },
    },
  });
  if (!c) return null;
  return { ...c, workerIds: c.workOrders.map((w) => w.workerId) };
}

/**
 * Loads access facts and enforces view (or manage) permission.
 * Returns 404 rather than 403 for complaints the caller may not see, to avoid
 * leaking the existence of other citizens' records (BOLA hardening).
 */
export async function assertComplaintAccess(
  p: AuthPrincipal,
  complaintId: string,
  mode: 'view' | 'manage' = 'view',
): Promise<{ subject: AccessSubject; facts: ComplaintScopeFacts }> {
  const [subject, facts] = await Promise.all([accessSubject(p), complaintFacts(complaintId)]);
  if (!facts || !canViewComplaint(subject, facts)) {
    if (facts && mode === 'manage' && canManageComplaint(subject, facts)) return { subject, facts };
    throw notFound('Complaint');
  }
  if (mode === 'manage' && !canManageComplaint(subject, facts)) throw forbidden();
  return { subject, facts };
}
