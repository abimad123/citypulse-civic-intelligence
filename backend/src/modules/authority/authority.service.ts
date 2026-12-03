import { z } from 'zod';
import { prisma } from '../../db/prisma.js';
import type { AuthPrincipal } from '../../types/auth.js';
import {
  jurisdictionsOverlap,
  workerCoversComplaint,
  workerVisibleToSubject,
  type Jurisdiction,
} from '../access/access.policy.js';
import { accessSubject, assertComplaintAccess } from '../access/access.service.js';
import { userWithProfile } from '../users/user.mapper.js';

export const authorityWorkersQuerySchema = z
  .object({
    complaintId: z.string().uuid().optional(),
    municipalityId: z.string().uuid().optional(),
    departmentId: z.string().uuid().optional(),
    wardId: z.string().uuid().optional(),
  })
  .strict();

export type AuthorityWorkersQuery = z.infer<typeof authorityWorkersQuerySchema>;

function matchesQueryFilters(wj: Jurisdiction, q: AuthorityWorkersQuery): boolean {
  if (q.municipalityId && wj.municipalityId !== q.municipalityId) return false;
  if (q.departmentId && wj.departmentId !== null && wj.departmentId !== q.departmentId) return false;
  if (q.wardId && wj.wardId !== null && wj.wardId !== q.wardId) return false;
  return true;
}

/**
 * Operational worker discovery for authority dispatch.
 * Returns only active WORKER accounts inside the caller's jurisdiction (or eligible
 * for the requested complaintId), with minimal dispatch fields (no email/phone/preferences).
 */
export async function listEligibleWorkers(p: AuthPrincipal, q: AuthorityWorkersQuery) {
  let targetComplaint: {
    municipalityId: string | null;
    departmentId: string | null;
    wardId: string | null;
  } | null = null;
  if (q.complaintId) {
    const { facts } = await assertComplaintAccess(p, q.complaintId, 'manage');
    if (!facts.municipalityId || !facts.departmentId) return [];
    targetComplaint = facts;
  }

  const subject = await accessSubject(p);
  if (subject.role === 'AUTHORITY' && subject.jurisdictions.length === 0) return [];

  const allowedMunicipalityIds =
    subject.role === 'AUTHORITY'
      ? [...new Set(subject.jurisdictions.map((j) => j.municipalityId))]
      : undefined;

  const workers = await prisma.user.findMany({
    where: {
      role: 'WORKER',
      status: 'ACTIVE',
      ...(allowedMunicipalityIds
        ? { staffAssignments: { some: { isActive: true, municipalityId: { in: allowedMunicipalityIds } } } }
        : {}),
    },
    ...userWithProfile,
    orderBy: { name: 'asc' },
    take: 100,
  });

  return workers
    .filter((w) => {
      const wj = w.staffAssignments;
      if (!workerVisibleToSubject(subject, wj)) return false;
      if (targetComplaint && !workerCoversComplaint(wj, targetComplaint)) return false;
      const hasMatchingAssignment = wj.some(
        (a) =>
          matchesQueryFilters(a, q) &&
          (subject.role === 'ADMIN' || subject.jurisdictions.some((aj) => jurisdictionsOverlap(aj, a))),
      );
      return hasMatchingAssignment;
    })
    .map((w) => {
      const sa = w.staffAssignments;
      const departments = [...new Set(sa.map((a) => a.department?.name ?? 'All Departments'))];
      const wards = [...new Set(sa.map((a) => a.ward?.name ?? 'All Wards'))];
      return {
        id: w.id,
        name: w.name,
        badgeId: w.badgeId,
        role: 'worker' as const,
        status: w.status,
        department: sa.length ? departments.join(', ') : undefined,
        ward: sa.length ? wards.join(', ') : undefined,
        jurisdictions: sa.map((a) => ({
          municipalityId: a.municipalityId,
          municipality: a.municipality.name,
          departmentId: a.departmentId,
          department: a.department?.name ?? null,
          wardId: a.wardId,
          ward: a.ward?.name ?? null,
        })),
      };
    });
}
