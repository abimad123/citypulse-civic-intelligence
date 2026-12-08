import { z } from 'zod';
import { prisma } from '../../db/prisma.js';
import type { AuthPrincipal } from '../../types/auth.js';
import { LANGUAGE_LABELS, OPEN_STAGES, STAGE_GROUPS, fromLabelOrCode } from '../../domain/labels.js';
import type { PreferredLanguage } from '../../generated/prisma/enums.js';
import { notFound } from '../../utils/errors.js';
import { toAuthUser, userWithProfile } from './user.mapper.js';
import { boolish } from '../complaints/complaint.schemas.js';

export const updateMeSchema = z
  .object({
    name: z.string().trim().min(2).max(100).optional(),
    phone: z
      .string()
      .regex(/^[6-9]\d{9}$/, 'Indian 10-digit mobile number expected')
      .nullable()
      .optional(),
  })
  .strict();

const opt = (max: number) => z.string().trim().max(max).nullable().optional();
export const preferencesSchema = z
  .object({
    allowCallVerification: boolish.optional(),
    preferredLanguage: z
      .string()
      .transform((v, ctx) => {
        const code = fromLabelOrCode<PreferredLanguage>(LANGUAGE_LABELS, v);
        if (!code) {
          ctx.addIssue({ code: z.ZodIssueCode.custom, message: 'Invalid preferredLanguage' });
          return z.NEVER;
        }
        return code;
      })
      .optional(),
    state: opt(100),
    district: opt(100),
    city: opt(150),
    ward: opt(100),
    pincode: z
      .string()
      .regex(/^[1-9]\d{5}$/)
      .nullable()
      .optional(),
    landmark: opt(200),
    autoStripMetadata: boolish.optional(),
    smsWhatsappAlerts: boolish.optional(),
    inAppNotifications: boolish.optional(),
    anonymousLeaderboard: boolish.optional(),
  })
  .strict();

export const profileSchema = updateMeSchema.merge(preferencesSchema).strict();

export async function getMe(userId: string) {
  const u = await prisma.user.findUnique({ where: { id: userId }, ...userWithProfile });
  if (!u) throw notFound('User');
  return toAuthUser(u);
}

export async function updateMe(userId: string, input: z.infer<typeof updateMeSchema>) {
  await prisma.user.update({ where: { id: userId }, data: input });
  return getMe(userId);
}

export async function updatePreferences(userId: string, input: z.infer<typeof preferencesSchema>) {
  await prisma.userPreference.upsert({ where: { userId }, create: { userId, ...input }, update: input });
  return getMe(userId);
}

export async function updateProfile(userId: string, input: z.infer<typeof profileSchema>) {
  const { name, phone, ...prefs } = input;
  await prisma.$transaction(async (tx) => {
    await tx.user.update({
      where: { id: userId },
      data: {
        ...(name !== undefined ? { name } : {}),
        ...(phone !== undefined ? { phone: phone ? `+91${phone}` : null } : {}),
      },
    });
    await tx.userPreference.upsert({
      where: { userId },
      create: { userId, ...prefs },
      update: prefs,
    });
  });
  return getMe(userId);
}

/** Role-specific personal metrics, all computed from database records. */
export async function myMetrics(p: AuthPrincipal) {
  if (p.role === 'CITIZEN') {
    const where = { reporterId: p.userId };
    const [total, inReview, fieldActive, resolved, rejected, resolvedRows] = await Promise.all([
      prisma.complaint.count({ where }),
      prisma.complaint.count({ where: { ...where, stage: { in: [...STAGE_GROUPS.IN_REVIEW] } } }),
      prisma.complaint.count({ where: { ...where, stage: { in: [...STAGE_GROUPS.FIELD_ACTIVE] } } }),
      prisma.complaint.count({ where: { ...where, stage: { in: [...STAGE_GROUPS.RESOLVED] } } }),
      prisma.complaint.count({ where: { ...where, stage: 'REJECTED' } }),
      prisma.complaint.findMany({
        where: { ...where, resolvedAt: { not: null } },
        select: { submittedAt: true, resolvedAt: true },
      }),
    ]);
    const hrs = resolvedRows.map((r) => (r.resolvedAt!.getTime() - r.submittedAt.getTime()) / 3_600_000);
    return {
      role: p.role,
      complaintsSubmitted: total,
      inReview,
      fieldActive,
      resolved,
      rejected,
      averageResolutionHours: hrs.length
        ? Math.round((hrs.reduce((a, b) => a + b, 0) / hrs.length) * 10) / 10
        : null,
    };
  }
  if (p.role === 'WORKER') {
    const [active, awaitingVerification, completed, rework, resolvedOrders] = await Promise.all([
      prisma.workOrder.count({
        where: { workerId: p.userId, status: { in: ['ASSIGNED', 'ACCEPTED', 'IN_PROGRESS'] } },
      }),
      prisma.workOrder.count({ where: { workerId: p.userId, status: 'SUBMITTED_FOR_VERIFICATION' } }),
      prisma.workOrder.count({ where: { workerId: p.userId, status: 'APPROVED' } }),
      prisma.workOrder.count({ where: { workerId: p.userId, status: 'REWORK_REQUIRED' } }),
      prisma.workOrder.findMany({
        where: { workerId: p.userId, status: 'APPROVED', completedAt: { not: null } },
        select: { startedAt: true, createdAt: true, completedAt: true },
      }),
    ]);
    const hrs = resolvedOrders.map(
      (w) => (w.completedAt!.getTime() - (w.startedAt ?? w.createdAt).getTime()) / 3_600_000,
    );
    return {
      role: p.role,
      activeWorkOrders: active,
      awaitingVerification,
      completed,
      reworkRequired: rework,
      averageResolutionHours: hrs.length
        ? Math.round((hrs.reduce((a, b) => a + b, 0) / hrs.length) * 10) / 10
        : null,
    };
  }
  const [reviewed, overrides, assigned, verified, reviewedRows] = await Promise.all([
    prisma.complaint.count({ where: { triageReviewedById: p.userId } }),
    prisma.complaint.count({ where: { triageReviewedById: p.userId, triageReviewState: 'OVERRIDDEN' } }),
    prisma.workOrder.count({ where: { assignedById: p.userId } }),
    prisma.resolutionReview.count({ where: { reviewerId: p.userId, reviewerType: 'AUTHORITY' } }),
    prisma.complaint.findMany({
      where: { triageReviewedById: p.userId, triageReviewedAt: { not: null } },
      select: { submittedAt: true, triageReviewedAt: true },
    }),
  ]);
  const triageHrs = reviewedRows.map(
    (c) => (c.triageReviewedAt!.getTime() - c.submittedAt.getTime()) / 3_600_000,
  );
  return {
    role: p.role,
    triageReviews: reviewed,
    triageOverrides: overrides,
    workOrdersAssigned: assigned,
    resolutionReviews: verified,
    averageTriageHours: triageHrs.length
      ? Math.round((triageHrs.reduce((a, b) => a + b, 0) / triageHrs.length) * 10) / 10
      : null,
    openStagesTracked: OPEN_STAGES,
  };
}
