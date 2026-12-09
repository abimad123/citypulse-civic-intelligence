import type { Prisma } from '../../generated/prisma/client.js';
import type { UserRole } from '../../generated/prisma/enums.js';
import { CATEGORY_LABELS, DURATION_LABELS, PRIORITY_LABELS, STAGE_LABELS } from '../../domain/labels.js';
import { availableActions } from '../../domain/lifecycle.js';
import { slaState } from '../sla/sla.policy.js';
import { signMediaUrl, toMediaDto } from '../media/media.service.js';
import { toFrontendAuditLog } from '../audit/audit.service.js';

export const complaintListInclude = {
  department: { select: { id: true, code: true, name: true } },
  ward: { select: { id: true, name: true } },
  media: { orderBy: { createdAt: 'asc' } },
  triageResults: { orderBy: { createdAt: 'desc' }, take: 1 },
  workOrders: {
    orderBy: { createdAt: 'desc' },
    take: 1,
    include: { worker: { select: { id: true, name: true, badgeId: true } } },
  },
  _count: {
    select: {
      duplicateCandidates: { where: { status: { not: 'NOT_DUPLICATE' } } },
      duplicateOf: { where: { status: { not: 'NOT_DUPLICATE' } } },
    },
  },
} satisfies Prisma.ComplaintInclude;

export const complaintDetailInclude = {
  ...complaintListInclude,
  recommendedDepartment: { select: { id: true, code: true, name: true } },
  municipality: { select: { id: true, code: true, name: true } },
  priorityAssessments: { orderBy: { createdAt: 'desc' } },
  workOrders: {
    orderBy: { createdAt: 'desc' },
    include: { worker: { select: { id: true, name: true, badgeId: true } } },
  },
  duplicateCandidates: {
    include: {
      candidateComplaint: { select: { id: true, ticketNumber: true, stage: true, category: true } },
    },
  },
  resolutionReviews: { orderBy: { createdAt: 'asc' } },
  triageReviewedBy: { select: { id: true, name: true } },
  events: {
    orderBy: { createdAt: 'asc' },
    include: { actor: { select: { id: true, name: true, role: true, badgeId: true } } },
  },
} satisfies Prisma.ComplaintInclude;

type ListRow = Prisma.ComplaintGetPayload<{ include: typeof complaintListInclude }>;
type DetailRow = Prisma.ComplaintGetPayload<{ include: typeof complaintDetailInclude }>;

export interface Viewer {
  userId: string;
  role: UserRole;
  isStaff: boolean;
}

/**
 * Frontend-compatible CivicComplaint (frontend/src/types/civic.ts) + backend fields.
 * NOTE: visionConfidence / nlpConfidence / fusionScore are null unless a REAL model service
 * produced them (AI_PROVIDER=http). They are never synthesised.
 */
export function toComplaintSummary(c: ListRow, viewer: Viewer) {
  const triage = c.triageResults[0];
  const modelResult = triage?.status === 'SUCCEEDED';
  const triageMeta = triage?.rawResponse && typeof triage.rawResponse === 'object'
    ? (triage.rawResponse as Record<string, unknown>)
    : {};
  const reportPhotos = c.media.filter((m) => m.kind === 'REPORT_PHOTO');
  const photo = reportPhotos[0];
  const after = [...c.media].reverse().find((m) => m.kind === 'AFTER_PHOTO');
  const duplicateCount = (c._count?.duplicateCandidates ?? 0) + (c._count?.duplicateOf ?? 0);
  const work = c.workOrders?.[0];
  return {
    id: c.id,
    ticketNumber: c.ticketNumber,
    title: c.title,
    description: c.description,
    category: CATEGORY_LABELS[c.category],
    categoryCode: c.category,
    department: c.department?.name ?? 'Unassigned',
    departmentId: c.department?.id ?? null,
    departmentCode: c.department?.code ?? null,
    priority: PRIORITY_LABELS[c.priority],
    priorityCode: c.priority,
    stage: STAGE_LABELS[c.stage],
    stageCode: c.stage,
    ward: c.ward?.name ?? c.wardName ?? '',
    wardId: c.ward?.id ?? null,
    city: c.city ?? undefined,
    state: c.state ?? undefined,
    district: c.district ?? undefined,
    pincode: c.pincode ?? undefined,
    landmark: c.landmark ?? undefined,
    lat: c.latitude,
    lng: c.longitude,
    imageUrl: photo ? signMediaUrl(photo.id) : '',
    imageUrls: reportPhotos.map((m) => signMediaUrl(m.id)),
    afterImageUrl: after ? signMediaUrl(after.id) : '',
    assignedWorkerName: (viewer.isStaff || c.reporterId === viewer.userId) ? work?.worker.name ?? null : null,
    assignedWorkerBadgeId: (viewer.isStaff || c.reporterId === viewer.userId) ? work?.worker.badgeId ?? null : null,
    visionConfidence: modelResult ? (triage.imageConfidence ?? null) : null,
    nlpConfidence: modelResult ? (triage.textConfidence ?? null) : null,
    fusionScore: modelResult ? (triage.fusionScore ?? null) : null,
    textUrgency: modelResult ? safeScore(triageMeta.textUrgency) : null,
    overallScore: modelResult ? (triage.fusionScore ?? null) : null,
    aiStatus: triage?.status ?? 'PENDING',
    triageReviewState: c.triageReviewState,
    needsReview: c.needsReview,
    reviewReasons: c.reviewReasons,
    issueDuration: c.issueDuration ? DURATION_LABELS[c.issueDuration] : undefined,
    nearSchoolOrHospital: c.nearSchoolOrHospital,
    trafficBlocked: c.trafficBlocked,
    openHazard: c.openHazard,
    ...slaState(c.slaDueAt, c.resolvedAt),
    createdAt: c.submittedAt.toISOString(),
    updatedAt: c.updatedAt.toISOString(),
    resolvedAt: c.resolvedAt?.toISOString() ?? null,
    closedAt: c.closedAt?.toISOString() ?? null,
    isMine: c.reporterId === viewer.userId,
    isDemoData: c.isDemoData,
    citizenReportCount: c.citizenReportCount,
    duplicateCount,
    auditLogs: [] as ReturnType<typeof toFrontendAuditLog>[],
  };
}

function safeScore(v: unknown): number | null {
  return typeof v === 'number' && Number.isFinite(v) ? v : null;
}

export function toComplaintDetail(c: DetailRow, viewer: Viewer) {
  const base = toComplaintSummary(c, viewer);
  const isReporter = c.reporterId === viewer.userId;
  const isAssignedWorker = c.workOrders.some((w) => w.workerId === viewer.userId && w.status !== 'CANCELLED');
  const showContact = viewer.isStaff || isReporter || (isAssignedWorker && c.allowCallVerification);
  const latestAssessment = c.priorityAssessments[0];
  const triage = c.triageResults[0];
  const actorForActions =
    viewer.role === 'CITIZEN' && !isReporter
      ? null
      : viewer.role === 'WORKER' && !isAssignedWorker
        ? null
        : viewer.role;
  return {
    ...base,
    auditLogs: c.events.map(toFrontendAuditLog),
    municipality: c.municipality,
    reportedCategory: c.reportedCategory ? CATEGORY_LABELS[c.reportedCategory] : null,
    contactPhone: showContact ? c.contactPhone : null,
    allowCallVerification: c.allowCallVerification,
    media: c.media.map(toMediaDto),
    triage: triage
      ? {
          id: triage.id,
          provider: triage.provider,
          status: triage.status,
          isFixture: triage.isFixture,
          isModelResult: triage.status === 'SUCCEEDED',
          modelName: triage.modelName,
          modelVersion: triage.modelVersion,
          predictedCategory: triage.predictedCategory,
          confidence: triage.confidence,
          textCategory: triage.textCategory,
          textConfidence: triage.textConfidence,
          imageCategory: triage.imageCategory,
          imageConfidence: triage.imageConfidence,
          fusionScore: triage.fusionScore,
          reviewRecommended: triage.reviewRecommended,
          reviewReasons: triage.reviewReasons,
          errorMessage: viewer.isStaff ? triage.errorMessage : null,
          durationMs: triage.durationMs,
          processedAt: triage.processedAt?.toISOString() ?? null,
        }
      : null,
    priorityRecommendation: latestAssessment
      ? {
          id: latestAssessment.id,
          recommendedPriority: latestAssessment.recommendedPriority,
          recommendedPriorityLabel: PRIORITY_LABELS[latestAssessment.recommendedPriority],
          score: latestAssessment.score,
          factors: latestAssessment.factors,
          rationale: latestAssessment.rationale,
          policyVersion: latestAssessment.policyVersion,
          reviewRequired: latestAssessment.reviewRequired,
          reviewReasons: latestAssessment.reviewReasons,
          createdAt: latestAssessment.createdAt.toISOString(),
        }
      : null,
    approvedPriority: c.triageReviewState === 'PENDING_REVIEW' ? null : c.priority,
    routing: {
      recommendedDepartment: c.recommendedDepartment,
      finalDepartment: c.department,
      rationale: c.routingRationale,
    },
    triageReview: {
      state: c.triageReviewState,
      reviewedBy: viewer.isStaff ? (c.triageReviewedBy ?? null) : null,
      reviewedAt: c.triageReviewedAt?.toISOString() ?? null,
    },
    workOrders:
      viewer.isStaff || isAssignedWorker
        ? c.workOrders.map((w) => ({
            id: w.id,
            status: w.status,
            worker: w.worker,
            instructions: w.instructions,
            dueAt: w.dueAt?.toISOString() ?? null,
            acceptedAt: w.acceptedAt?.toISOString() ?? null,
            startedAt: w.startedAt?.toISOString() ?? null,
            submittedAt: w.submittedAt?.toISOString() ?? null,
            completedAt: w.completedAt?.toISOString() ?? null,
            completionNotes: w.completionNotes,
            createdAt: w.createdAt.toISOString(),
          }))
        : [],
    duplicateCandidates: viewer.isStaff
      ? c.duplicateCandidates.map((d) => ({
          id: d.id,
          candidate: d.candidateComplaint,
          distanceMetres: Math.round(d.distanceMetres * 10) / 10,
          status: d.status,
          reviewReason: d.reviewReason,
          reviewedAt: d.reviewedAt?.toISOString() ?? null,
        }))
      : [],
    resolutionReviews: c.resolutionReviews.map((r) => ({
      id: r.id,
      reviewerType: r.reviewerType,
      decision: r.decision,
      comment: r.comment,
      createdAt: r.createdAt.toISOString(),
    })),
    availableActions: actorForActions ? availableActions(c.stage, actorForActions) : [],
  };
}
export type ComplaintSummaryDto = ReturnType<typeof toComplaintSummary>;
export type ComplaintDetailDto = ReturnType<typeof toComplaintDetail>;
