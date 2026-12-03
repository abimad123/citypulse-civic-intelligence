import type { Prisma } from '../../generated/prisma/client.js';
import { LANGUAGE_LABELS, ROLE_TO_FRONTEND } from '../../domain/labels.js';

export const userWithProfile = {
  include: {
    preferences: true,
    staffAssignments: {
      where: { isActive: true },
      include: { department: true, ward: true, municipality: true },
    },
  },
} satisfies Prisma.UserDefaultArgs;

export type UserWithProfile = Prisma.UserGetPayload<typeof userWithProfile>;

/**
 * Frontend-compatible AuthUser (frontend/src/types/auth.ts) plus `roleCode` and `status`.
 * Never includes passwordHash or session data.
 */
export function toAuthUser(u: UserWithProfile) {
  const sa = u.staffAssignments;
  const departments = [...new Set(sa.map((a) => a.department?.name ?? 'All Departments'))];
  const wards = [...new Set(sa.map((a) => a.ward?.name ?? 'All Wards'))];
  const p = u.preferences;
  return {
    id: u.id,
    name: u.name,
    email: u.email,
    role: ROLE_TO_FRONTEND[u.role],
    roleCode: u.role,
    status: u.status,
    badgeId: u.badgeId,
    department: sa.length ? departments.join(', ') : undefined,
    ward: sa.length ? wards.join(', ') : (p?.ward ?? undefined),
    phone: u.phone ?? undefined,
    jurisdictions: sa.map((a) => ({
      municipalityId: a.municipalityId,
      municipality: a.municipality.name,
      departmentId: a.departmentId,
      department: a.department?.name ?? null,
      wardId: a.wardId,
      ward: a.ward?.name ?? null,
    })),
    preferences: p
      ? {
          phone: u.phone ?? undefined,
          allowCallVerification: p.allowCallVerification,
          preferredLanguage: LANGUAGE_LABELS[p.preferredLanguage],
          state: p.state ?? undefined,
          district: p.district ?? undefined,
          city: p.city ?? undefined,
          ward: p.ward ?? undefined,
          pincode: p.pincode ?? undefined,
          landmark: p.landmark ?? undefined,
          autoStripMetadata: p.autoStripMetadata,
          smsWhatsappAlerts: p.smsWhatsappAlerts,
          inAppNotifications: p.inAppNotifications,
          anonymousLeaderboard: p.anonymousLeaderboard,
        }
      : undefined,
    createdAt: u.createdAt.toISOString(),
  };
}
export type AuthUserDto = ReturnType<typeof toAuthUser>;
