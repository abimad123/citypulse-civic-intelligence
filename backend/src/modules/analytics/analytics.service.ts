import { prisma } from '../../db/prisma.js';
import type { Prisma } from '../../generated/prisma/client.js';
import { CATEGORY_LABELS, OPEN_STAGES } from '../../domain/labels.js';
import type { AuthPrincipal } from '../../types/auth.js';
import { sha256Hex } from '../../utils/crypto.js';
import { env } from '../../config/env.js';
import { accessSubject, complaintScopeWhere } from '../access/access.service.js';
import { activeSlaPolicy } from '../policies/policy.service.js';

async function scope(p: AuthPrincipal): Promise<Prisma.ComplaintWhereInput> {
  return complaintScopeWhere(await accessSubject(p));
}

const countBy = <K extends string>(rows: { key: K; n: number }[]) =>
  Object.fromEntries(rows.map((r) => [r.key, r.n])) as Record<K, number>;

/**
 * SLA compliance definition:
 *   denominator = complaints in scope with a resolvedAt timestamp AND an SLA deadline
 *                 (stages RESOLVED/CLOSED; rejected complaints have no resolvedAt and are excluded;
 *                  reopened complaints have resolvedAt cleared and are excluded until resolved again)
 *   numerator   = those whose resolvedAt <= slaDueAt
 *   null when the denominator is 0 (no fabricated percentage).
 */
export async function slaMetrics(p: AuthPrincipal) {
  const where = await scope(p);
  const now = new Date();
  const [resolved, openOverdue, openTotal] = await Promise.all([
    prisma.complaint.findMany({
      where: { AND: [where, { resolvedAt: { not: null }, slaDueAt: { not: null } }] },
      select: { submittedAt: true, resolvedAt: true, slaDueAt: true },
    }),
    prisma.complaint.count({
      where: { AND: [where, { stage: { in: OPEN_STAGES }, slaDueAt: { lt: now } }] },
    }),
    prisma.complaint.count({ where: { AND: [where, { stage: { in: OPEN_STAGES } }] } }),
  ]);
  const met = resolved.filter((r) => r.resolvedAt! <= r.slaDueAt!).length;
  const hours = resolved.map((r) => (r.resolvedAt!.getTime() - r.submittedAt.getTime()) / 3_600_000);
  const policy = await activeSlaPolicy(prisma, null);
  return {
    definition:
      'compliance = resolved-by-deadline / resolved complaints with a deadline (in your scope). Rejected and currently-reopened complaints are excluded.',
    policy: {
      version: policy.version,
      hoursByPriority: policy.hours,
      note: 'Demonstration SLA values, not official municipal guarantees',
    },
    resolvedWithDeadline: resolved.length,
    resolvedWithinSla: met,
    complianceRate: resolved.length ? Math.round((met / resolved.length) * 10_000) / 10_000 : null,
    breachedResolved: resolved.length - met,
    openComplaints: openTotal,
    openOverdue,
    averageResolutionHours: hours.length
      ? Math.round((hours.reduce((a, b) => a + b, 0) / hours.length) * 10) / 10
      : null,
  };
}

export async function dashboard(p: AuthPrincipal) {
  const where = await scope(p);
  const [
    byStage,
    byPriority,
    byCategory,
    total,
    pendingReview,
    unassigned,
    reviewed,
    overridden,
    triageStatus,
    aiLatency,
    sla,
    deptLoad,
  ] = await Promise.all([
    prisma.complaint.groupBy({ by: ['stage'], where, _count: { _all: true } }),
    prisma.complaint.groupBy({
      by: ['priority'],
      where: { AND: [where, { stage: { in: OPEN_STAGES } }] },
      _count: { _all: true },
    }),
    prisma.complaint.groupBy({ by: ['category'], where, _count: { _all: true } }),
    prisma.complaint.count({ where }),
    prisma.complaint.count({ where: { AND: [where, { stage: { in: ['SUBMITTED', 'AI_ANALYZED'] } }] } }),
    prisma.complaint.count({
      where: { AND: [where, { stage: { in: ['AUTHORITY_VERIFIED', 'REOPENED'] } }] },
    }),
    prisma.complaint.count({
      where: { AND: [where, { triageReviewState: { in: ['CONFIRMED', 'OVERRIDDEN'] } }] },
    }),
    prisma.complaint.count({ where: { AND: [where, { triageReviewState: 'OVERRIDDEN' }] } }),
    prisma.aiTriageResult.groupBy({ by: ['status'], where: { complaint: where }, _count: { _all: true } }),
    prisma.aiTriageResult.aggregate({
      where: { complaint: where, status: 'SUCCEEDED' },
      _avg: { durationMs: true },
      _count: { _all: true },
    }),
    slaMetrics(p),
    prisma.complaint.groupBy({
      by: ['departmentId'],
      where: { AND: [where, { stage: { in: OPEN_STAGES } }] },
      _count: { _all: true },
    }),
  ]);
  const deptNames = await prisma.department.findMany({
    where: { id: { in: deptLoad.map((d) => d.departmentId).filter((x): x is string => !!x) } },
    select: { id: true, name: true },
  });
  return {
    generatedAt: new Date().toISOString(),
    totals: {
      complaints: total,
      pendingTriageReview: pendingReview,
      awaitingAssignment: unassigned,
      open: sla.openComplaints,
      overdueOpen: sla.openOverdue,
    },
    byStage: countBy(byStage.map((r) => ({ key: r.stage, n: r._count._all }))),
    openByPriority: countBy(byPriority.map((r) => ({ key: r.priority, n: r._count._all }))),
    byCategory: countBy(byCategory.map((r) => ({ key: r.category, n: r._count._all }))),
    departmentWorkload: deptLoad.map((d) => ({
      departmentId: d.departmentId,
      department: deptNames.find((x) => x.id === d.departmentId)?.name ?? 'Unrouted',
      openComplaints: d._count._all,
    })),
    humanReview: {
      reviewed,
      overridden,
      overrideRate: reviewed ? Math.round((overridden / reviewed) * 10_000) / 10_000 : null,
    },
    aiInference: {
      byStatus: countBy(triageStatus.map((r) => ({ key: r.status, n: r._count._all }))),
      successfulModelCalls: aiLatency._count._all,
      averageLatencyMs: aiLatency._avg.durationMs !== null ? Math.round(aiLatency._avg.durationMs) : null,
    },
    sla,
  };
}

export async function wardStats(p: AuthPrincipal) {
  const where = await scope(p);
  const [all, open, overdue] = await Promise.all([
    prisma.complaint.groupBy({ by: ['wardId', 'wardName'], where, _count: { _all: true } }),
    prisma.complaint.groupBy({
      by: ['wardId'],
      where: { AND: [where, { stage: { in: OPEN_STAGES } }] },
      _count: { _all: true },
    }),
    prisma.complaint.groupBy({
      by: ['wardId'],
      where: { AND: [where, { stage: { in: OPEN_STAGES }, slaDueAt: { lt: new Date() } }] },
      _count: { _all: true },
    }),
  ]);
  const merged = new Map<
    string,
    { wardId: string | null; ward: string; total: number; open: number; overdueOpen: number }
  >();
  for (const r of all) {
    const k = r.wardId ?? `name:${r.wardName ?? 'Unknown'}`;
    const prev = merged.get(k);
    merged.set(k, {
      wardId: r.wardId,
      ward: r.wardName ?? 'Unknown',
      total: (prev?.total ?? 0) + r._count._all,
      open: 0,
      overdueOpen: 0,
    });
  }
  for (const r of open) if (r.wardId && merged.has(r.wardId)) merged.get(r.wardId)!.open = r._count._all;
  for (const r of overdue)
    if (r.wardId && merged.has(r.wardId)) merged.get(r.wardId)!.overdueOpen = r._count._all;
  return {
    measure: 'RAW_REPORTED_COMPLAINTS',
    caveat:
      'Raw counts only. No population/exposure denominators are available, so wards cannot be compared as rates.',
    wards: [...merged.values()].sort((a, b) => b.total - a.total),
  };
}

export async function categoryStats(p: AuthPrincipal) {
  const where = await scope(p);
  const [all, open, overridden] = await Promise.all([
    prisma.complaint.groupBy({ by: ['category'], where, _count: { _all: true } }),
    prisma.complaint.groupBy({
      by: ['category'],
      where: { AND: [where, { stage: { in: OPEN_STAGES } }] },
      _count: { _all: true },
    }),
    prisma.complaint.groupBy({
      by: ['category'],
      where: { AND: [where, { triageReviewState: 'OVERRIDDEN' }] },
      _count: { _all: true },
    }),
  ]);
  const find = (rows: typeof open, c: string) => rows.find((r) => r.category === c)?._count._all ?? 0;
  return {
    measure: 'RAW_REPORTED_COMPLAINTS',
    categories: all.map((r) => ({
      categoryCode: r.category,
      category: CATEGORY_LABELS[r.category],
      total: r._count._all,
      open: find(open, r.category),
      overriddenAtTriage: find(overridden, r.category),
    })),
  };
}

/**
 * Privacy-conscious evaluation export: no names, contacts, free text, media or precise
 * coordinates. Complaint ids are replaced by a keyed hash. Human-approved values are
 * NOT independent ground truth — see docs/research-evaluation.md.
 */
export async function evaluationExport(p: AuthPrincipal) {
  const where = await scope(p);
  const rows = await prisma.complaint.findMany({
    where: { AND: [where, { triageReviewState: { in: ['CONFIRMED', 'OVERRIDDEN'] } }] },
    select: {
      id: true,
      category: true,
      priority: true,
      triageReviewState: true,
      submittedAt: true,
      stage: true,
      reportedCategory: true,
      department: { select: { code: true } },
      recommendedDepartment: { select: { code: true } },
      triageResults: {
        orderBy: { createdAt: 'asc' },
        take: 1,
        select: {
          status: true,
          predictedCategory: true,
          confidence: true,
          modelName: true,
          modelVersion: true,
          isFixture: true,
        },
      },
      priorityAssessments: {
        orderBy: { createdAt: 'asc' },
        take: 1,
        select: { recommendedPriority: true, score: true, policyVersion: true },
      },
      duplicateCandidates: { select: { status: true } },
    },
    orderBy: { submittedAt: 'asc' },
    take: 20_000,
  });
  return rows.map((r) => {
    const t = r.triageResults[0];
    const a = r.priorityAssessments[0];
    return {
      caseKey: sha256Hex(`${env.MEDIA_URL_SECRET}:eval:${r.id}`).slice(0, 16),
      submittedMonth: r.submittedAt.toISOString().slice(0, 7),
      stage: r.stage,
      triageStatus: t?.status ?? null,
      isFixture: t?.isFixture ?? null,
      model: t?.modelName ? `${t.modelName}@${t.modelVersion}` : null,
      predictedCategory: t?.predictedCategory ?? null,
      predictedConfidence: t?.confidence ?? null,
      citizenReportedCategory: r.reportedCategory,
      approvedCategory: r.category,
      recommendedPriority: a?.recommendedPriority ?? null,
      priorityScore: a?.score ?? null,
      priorityPolicyVersion: a?.policyVersion ?? null,
      approvedPriority: r.priority,
      recommendedDepartment: r.recommendedDepartment?.code ?? null,
      finalDepartment: r.department?.code ?? null,
      reviewOutcome: r.triageReviewState,
      duplicateCandidates: r.duplicateCandidates.length,
      duplicatesConfirmed: r.duplicateCandidates.filter((d) => d.status === 'CONFIRMED_DUPLICATE').length,
      duplicatesRejected: r.duplicateCandidates.filter((d) => d.status === 'NOT_DUPLICATE').length,
    };
  });
}

export function toCsv(rows: Record<string, unknown>[]): string {
  if (!rows.length) return '';
  const headers = Object.keys(rows[0]!);
  const esc = (v: unknown) => {
    const s = v === null || v === undefined ? '' : String(v);
    const safe = /^[=+\-@\t\r]/.test(s) ? `'${s}` : s; // CSV formula-injection guard
    return /[",\n]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
  };
  return [headers.join(','), ...rows.map((r) => headers.map((h) => esc(r[h])).join(','))].join('\n');
}
