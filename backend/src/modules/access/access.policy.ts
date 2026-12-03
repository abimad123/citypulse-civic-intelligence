/**
 * Resource-level authorization rules (pure functions, unit tested).
 *
 *  CITIZEN   – only complaints they reported.
 *  WORKER    – only complaints with a (non-cancelled) work order assigned to them.
 *  AUTHORITY – complaints inside an active StaffAssignment: same municipality, and
 *              department/ward matching when the assignment restricts them
 *              (null department/ward = all). Complaints still being triaged with no
 *              department yet are visible to municipality-wide (all-department) staff.
 *  ADMIN     – everything.
 */
import type { UserRole } from '../../generated/prisma/enums.js';

export interface Jurisdiction {
  municipalityId: string;
  departmentId: string | null;
  wardId: string | null;
}

export interface ComplaintScopeFacts {
  reporterId: string;
  municipalityId: string | null;
  departmentId: string | null;
  wardId: string | null;
  workerIds: string[];
}

export interface AccessSubject {
  userId: string;
  role: UserRole;
  jurisdictions: Jurisdiction[];
}

export function jurisdictionCovers(
  j: Jurisdiction,
  c: Pick<ComplaintScopeFacts, 'municipalityId' | 'departmentId' | 'wardId'>,
): boolean {
  if (!c.municipalityId || j.municipalityId !== c.municipalityId) return false;
  if (j.departmentId !== null && j.departmentId !== c.departmentId) return false;
  if (j.wardId !== null && j.wardId !== c.wardId) return false;
  return true;
}

export function canViewComplaint(s: AccessSubject, c: ComplaintScopeFacts): boolean {
  switch (s.role) {
    case 'ADMIN':
      return true;
    case 'CITIZEN':
      return c.reporterId === s.userId;
    case 'WORKER':
      return c.workerIds.includes(s.userId);
    case 'AUTHORITY':
      return s.jurisdictions.some((j) => jurisdictionCovers(j, c));
    default:
      return false;
  }
}

/** Staff management actions (review, assign, verify) require AUTHORITY jurisdiction or ADMIN. */
export function canManageComplaint(s: AccessSubject, c: ComplaintScopeFacts): boolean {
  if (s.role === 'ADMIN') return true;
  if (s.role !== 'AUTHORITY') return false;
  return s.jurisdictions.some((j) => jurisdictionCovers(j, c));
}

export function jurisdictionsOverlap(a: Jurisdiction, b: Jurisdiction): boolean {
  if (a.municipalityId !== b.municipalityId) return false;
  if (a.departmentId !== null && b.departmentId !== null && a.departmentId !== b.departmentId) return false;
  if (a.wardId !== null && b.wardId !== null && a.wardId !== b.wardId) return false;
  return true;
}

export function workerCoversComplaint(
  workerJurisdictions: Jurisdiction[],
  c: Pick<ComplaintScopeFacts, 'municipalityId' | 'departmentId' | 'wardId'>,
): boolean {
  return workerJurisdictions.some((j) => jurisdictionCovers(j, c));
}

export function workerVisibleToSubject(s: AccessSubject, workerJurisdictions: Jurisdiction[]): boolean {
  if (s.role === 'ADMIN') return true;
  if (s.role !== 'AUTHORITY') return false;
  return s.jurisdictions.some((aj) => workerJurisdictions.some((wj) => jurisdictionsOverlap(aj, wj)));
}
