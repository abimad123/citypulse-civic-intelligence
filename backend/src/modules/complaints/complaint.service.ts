import { randomUUID } from 'node:crypto';
import { env } from '../../config/env.js';
import { prisma, type Tx } from '../../db/prisma.js';
import type { Prisma } from '../../generated/prisma/client.js';
import type { ComplaintCategory, ComplaintStage, MediaKind } from '../../generated/prisma/enums.js';
import { CATEGORY_LABELS, OPEN_STAGES, STAGE_GROUPS } from '../../domain/labels.js';
import type { AuthPrincipal } from '../../types/auth.js';
import { AppError, forbidden, notFound } from '../../utils/errors.js';
import { logger } from '../../utils/logger.js';
import { aiProvider } from '../../integrations/ai/index.js';
import { fuseCivicEvidence, interpretOutcome, type InterpretedTriage } from '../triage/triage.interpret.js';
import { assessPriority } from '../priority/priority.engine.js';
import { recommendDepartment } from '../routing/routing.engine.js';
import { slaDeadline } from '../sla/sla.policy.js';
import { activePriorityPolicy, activeSlaPolicy } from '../policies/policy.service.js';
import { recordEvent, listEvents, toTimelineDto, toAuditEventDto } from '../audit/audit.service.js';
import { authoritiesFor, notify } from '../notifications/notification.service.js';
import {
  deleteStoredFiles,
  prepareFile,
  storeFiles,
  type PreparedFile,
  type StoredFile,
} from '../media/media.service.js';
import type { UploadedFiles } from '../media/upload.middleware.js';
import { accessSubject, assertComplaintAccess, complaintScopeWhere } from '../access/access.service.js';
import { findMunicipalityForPoint, findNearbyOpen, findWard } from './geo.repository.js';
import type { CreateComplaintInput, ListComplaintsQuery } from './complaint.schemas.js';
import {
  complaintDetailInclude,
  complaintListInclude,
  toComplaintDetail,
  toComplaintSummary,
  type Viewer,
} from './complaint.mapper.js';

export const viewerOf = (p: AuthPrincipal): Viewer => ({
  userId: p.userId,
  role: p.role,
  isStaff: p.role === 'AUTHORITY' || p.role === 'ADMIN',
});

async function nextTicketNumber(tx: Tx, now: Date): Promise<string> {
  const year = now.getUTCFullYear();
  const row = await tx.ticketCounter.upsert({
    where: { year },
    create: { year, value: 1 },
    update: { value: { increment: 1 } },
  });
  return `TKT-${year}-${String(row.value).padStart(6, '0')}`;
}

export async function prepareUploads(
  files: UploadedFiles | undefined,
  map: Partial<Record<keyof UploadedFiles, MediaKind>>,
) {
  const prepared: PreparedFile[] = [];
  for (const [field, kind] of Object.entries(map) as [keyof UploadedFiles, MediaKind][]) {
    for (const f of files?.[field] ?? []) prepared.push(await prepareFile(f, kind));
  }
  return prepared;
}

export function mediaRows(
  complaintId: string,
  uploadedById: string,
  stored: StoredFile[],
  workOrderId?: string,
) {
  return stored.map((s) => ({
    complaintId,
    uploadedById,
    kind: s.kind,
    storageProvider: s.storageProvider,
    storageKey: s.storageKey,
    mimeType: s.mimeType,
    sizeBytes: s.buffer.length,
    checksumSha256: s.checksumSha256,
    originalName: s.originalName,
    metadataStripped: s.metadataStripped,
    workOrderId: workOrderId ?? null,
  }));
}

/** Chooses the working category; every choice stays a recommendation until staff review. */
export function chooseWorkingCategory(
  t: InterpretedTriage,
  reported: ComplaintCategory | undefined,
): {
  category: ComplaintCategory;
  source: 'model' | 'fixture' | 'text' | 'citizen' | 'none';
} {
  if (t.status === 'SUCCEEDED' && t.predictedCategory)
    return { category: t.predictedCategory, source: 'model' };
  if (t.status === 'FIXTURE' && t.predictedCategory && t.predictedCategory !== 'UNKNOWN')
    return { category: t.predictedCategory, source: 'fixture' };
  if (t.status === 'FAILED' && t.textCategory && t.predictedCategory)
    return { category: t.predictedCategory, source: 'text' };
  if (reported) return { category: reported, source: 'citizen' };
  return { category: 'UNKNOWN', source: 'none' };
}

export async function createComplaint(
  p: AuthPrincipal,
  input: CreateComplaintInput,
  files: UploadedFiles | undefined,
) {
  if (p.role !== 'CITIZEN') throw forbidden('Only citizens can submit complaints');
  const prepared = await prepareUploads(files, { photos: 'REPORT_PHOTO', audio: 'REPORT_AUDIO' });
  const complaintId = randomUUID();
  const now = new Date();

  // 1) AI inference outside the DB transaction (may be slow / unavailable).
  const provider = aiProvider();
  const firstPhoto = prepared.find((f) => f.kind === 'REPORT_PHOTO');
  const outcome = await provider.infer({
    complaintReference: complaintId,
    description: input.description,
    language: input.language,
    image:
      provider.name === 'http' && firstPhoto
        ? { mimeType: firstPhoto.mimeType, base64: firstPhoto.buffer.toString('base64') }
        : undefined,
  });
  if (outcome.kind === 'failure') {
    logger.warn(
      { provider: provider.name, complaintReference: complaintId, error: outcome.error, durationMs: outcome.durationMs },
      'AI inference unavailable; applying deterministic complaint fallback',
    );
  }
  const triage = fuseCivicEvidence(interpretOutcome(provider.name, outcome, env.AI_LOW_CONFIDENCE_THRESHOLD), {
    title: input.title,
    description: input.description,
    reported: input.reportedCategory,
  });
  const working = chooseWorkingCategory(triage, input.reportedCategory);

  // 2) Persist files, then everything else atomically; remove files if the transaction fails.
  const stored = await storeFiles(complaintId, prepared);
  const merged: { current: { id: string; ticketNumber: string } | null } = { current: null };
  try {
    await prisma.$transaction(
      async (tx) => {
        const municipality = await findMunicipalityForPoint(tx, input.latitude, input.longitude);
        const ward = municipality
          ? await findWard(tx, municipality.id, input.ward, input.latitude, input.longitude)
          : null;
        const nearby =
          working.category === 'UNKNOWN'
            ? []
            : await findNearbyOpen(tx, {
                lat: input.latitude,
                lng: input.longitude,
                radiusMetres: 50,
                category: working.category,
                openStages: OPEN_STAGES,
              });

        const own = nearby.find((n) => n.reporterId === p.userId && now.getTime() - n.submittedAt.getTime() <= 86_400_000);
        if (own) throw new AppError(409, 'CONFLICT', `You already reported this issue as ${own.ticketNumber}. Add evidence to that ticket instead.`, { ticketNumber: own.ticketNumber });

        const master = nearby.find((n) => n.reporterId !== p.userId && n.distanceMetres <= 35);
        if (master) {
          const row = await tx.complaint.findUniqueOrThrow({
            where: { id: master.id },
            select: { citizenReportCount: true, priority: true, municipalityId: true, departmentId: true, wardId: true },
          });
          const count = row.citizenReportCount + 1;
          const priority = count >= 5 && row.priority !== 'P1_CRITICAL'
            ? 'P1_CRITICAL'
            : count >= 3 && row.priority === 'P3_MEDIUM'
              ? 'P2_HIGH'
              : row.priority;
          await tx.complaint.update({
            where: { id: master.id },
            data: { citizenReportCount: { increment: 1 }, priority },
          });
          if (stored.length) await tx.complaintMedia.createMany({ data: mediaRows(master.id, p.userId, stored) });
          await recordEvent(tx, {
            complaintId: master.id,
            actorId: p.userId,
            actorRole: 'CITIZEN',
            eventType: 'MEDIA_ATTACHED',
            reason: `Additional citizen report merged into ${master.ticketNumber}${priority !== row.priority ? `; priority raised to ${priority}` : ''}`,
            changes: {
              mergedReport: true,
              citizenReportCount: count,
              note: input.description,
              files: stored.map((s) => ({ kind: s.kind, checksum: s.checksumSha256 })),
              previousPriority: row.priority,
              priority,
            },
          });
          const staff = await authoritiesFor(tx, {
            municipalityId: row.municipalityId,
            departmentId: row.departmentId,
            wardId: row.wardId,
          });
          await notify(tx, staff, {
            type: 'COMPLAINT_SUBMITTED',
            title: `Additional report for ${master.ticketNumber}`,
            body: `Another citizen reported the same ${CATEGORY_LABELS[working.category]} issue nearby.`,
            complaintId: master.id,
          });
          merged.current = { id: master.id, ticketNumber: master.ticketNumber };
          return;
        }

        const ticketNumber = await nextTicketNumber(tx, now);

        const policy = await activePriorityPolicy(tx, municipality?.id ?? null);
        const assessment = assessPriority(
          {
            category: working.category,
            openHazard: input.openHazard,
            trafficBlocked: input.trafficBlocked,
            nearSchoolOrHospital: input.nearSchoolOrHospital,
            issueDuration: input.issueDuration ?? null,
            corroboratingReports: nearby.length,
            classificationConfidence: triage.confidence,
            classificationSource:
              working.source === 'model' ? 'model' : working.source === 'fixture' ? 'fixture' : 'none',
          },
          policy.config,
          policy.version,
        );

        const rules = municipality
          ? await tx.routingRule.findMany({
              where: { municipalityId: municipality.id, isActive: true },
              include: { department: true },
            })
          : [];
        const routing = recommendDepartment({
          category: working.category,
          municipalityId: municipality?.id ?? null,
          wardId: ward?.id ?? null,
          rules: rules.map((r) => ({
            id: r.id,
            category: r.category,
            wardId: r.wardId,
            departmentId: r.departmentId,
            departmentName: r.department.name,
            isActive: r.isActive,
          })),
        });

        const sla = await activeSlaPolicy(tx, municipality?.id ?? null);
        const reviewReasons = [
          ...new Set([
            ...triage.reviewReasons,
            ...assessment.reviewReasons,
            ...(routing.reviewReason ? [routing.reviewReason] : []),
            ...(nearby.length ? ['DUPLICATE_CANDIDATES_PENDING'] : []),
            ...(working.source === 'citizen' ? ['CATEGORY_FROM_CITIZEN_ONLY'] : []),
          ]),
        ];
        const stage: ComplaintStage = triage.isModelResult ? 'AI_ANALYZED' : 'SUBMITTED';
        const title =
          input.title ??
          `${working.category === 'UNKNOWN' ? 'Civic issue' : CATEGORY_LABELS[working.category]} reported near ${
            input.landmark ?? ward?.name ?? input.ward ?? input.city ?? 'reported location'
          }`;

        await tx.complaint.create({
          data: {
            id: complaintId,
            ticketNumber,
            reporterId: p.userId,
            title: title.slice(0, 160),
            description: input.description,
            reportedCategory: input.reportedCategory ?? null,
            category: working.category,
            priority: assessment.recommendedPriority,
            stage,
            departmentId: routing.departmentId,
            recommendedDepartmentId: routing.departmentId,
            routingRationale: { ...routing },
            needsReview: true, // every new complaint passes through human triage review
            reviewReasons,
            municipalityId: municipality?.id ?? null,
            wardId: ward?.id ?? null,
            wardName: ward?.name ?? input.ward ?? null,
            state: input.state ?? null,
            district: input.district ?? null,
            city: input.city ?? null,
            pincode: input.pincode ?? null,
            landmark: input.landmark ?? null,
            latitude: input.latitude,
            longitude: input.longitude,
            issueDuration: input.issueDuration ?? null,
            nearSchoolOrHospital: input.nearSchoolOrHospital,
            trafficBlocked: input.trafficBlocked,
            openHazard: input.openHazard,
            contactPhone: input.contactPhone ?? null,
            allowCallVerification: input.allowCallVerification,
            slaPolicyId: sla.id,
            slaDueAt: slaDeadline(now, assessment.recommendedPriority, sla.hours),
            submittedAt: now,
          },
        });

        if (stored.length)
          await tx.complaintMedia.createMany({ data: mediaRows(complaintId, p.userId, stored) });
        await tx.aiTriageResult.create({
          data: {
            complaintId,
            provider: triage.provider,
            status: triage.status,
            isFixture: triage.isFixture,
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
            errorMessage: triage.errorMessage,
            rawResponse: (triage.rawResponse ?? undefined) as Prisma.InputJsonValue | undefined,
            durationMs: triage.durationMs,
            processedAt: triage.processedAt,
          },
        });
        await tx.priorityAssessment.create({
          data: {
            complaintId,
            policyId: policy.id,
            policyVersion: assessment.policyVersion,
            recommendedPriority: assessment.recommendedPriority,
            score: assessment.score,
            factors: assessment.factors as unknown as Prisma.InputJsonValue,
            rationale: assessment.rationale,
            inputSnapshot: assessment.inputSnapshot as unknown as Prisma.InputJsonValue,
            reviewRequired: assessment.reviewRequired,
            reviewReasons: assessment.reviewReasons,
          },
        });
        if (nearby.length) {
          await tx.duplicateCandidate.createMany({
            data: nearby.map((n) => ({
              complaintId,
              candidateComplaintId: n.id,
              distanceMetres: n.distanceMetres,
            })),
          });
        }

        const actor = { complaintId, actorId: p.userId, actorRole: 'CITIZEN' as const };
        await recordEvent(tx, {
          ...actor,
          eventType: 'COMPLAINT_SUBMITTED',
          toStage: 'SUBMITTED',
          reason: 'Complaint submitted by citizen',
        });
        if (stored.length)
          await recordEvent(tx, {
            ...actor,
            eventType: 'MEDIA_ATTACHED',
            changes: { files: stored.map((s) => ({ kind: s.kind, checksum: s.checksumSha256 })) },
          });
        const sys = { complaintId, actorId: null, actorRole: 'SYSTEM' as const };
        await recordEvent(tx, {
          ...sys,
          eventType: 'AI_TRIAGE_RECORDED',
          fromStage: triage.isModelResult ? 'SUBMITTED' : null,
          toStage: triage.isModelResult ? 'AI_ANALYZED' : null,
          reason:
            triage.status === 'SUCCEEDED'
              ? `Model ${triage.modelName}@${triage.modelVersion} predicted ${triage.predictedCategory}`
              : triage.status === 'FIXTURE'
                ? 'Development keyword fixture (not a model) suggested a category; human review required'
                : triage.status === 'FAILED'
                  ? 'AI service unavailable; complaint routed to manual review'
                  : 'AI disabled; complaint routed to manual review',
          changes: {
            status: triage.status,
            predictedCategory: triage.predictedCategory,
            confidence: triage.confidence,
          },
        });
        await recordEvent(tx, {
          ...sys,
          eventType: 'PRIORITY_ASSESSED',
          reason: assessment.rationale,
          changes: {
            recommendedPriority: assessment.recommendedPriority,
            score: assessment.score,
            policyVersion: assessment.policyVersion,
          },
        });
        await recordEvent(tx, {
          ...sys,
          eventType: 'ROUTING_RECOMMENDED',
          reason: routing.rationale,
          changes: { departmentId: routing.departmentId, matchedOn: routing.matchedOn },
        });
        if (nearby.length)
          await recordEvent(tx, {
            ...sys,
            eventType: 'DUPLICATE_CANDIDATES_FOUND',
            reason: `${nearby.length} unresolved same-category complaint(s) within ${env.DUPLICATE_RADIUS_METRES} m (candidates only, pending human review)`,
            changes: {
              candidates: nearby.map((n) => ({
                ticketNumber: n.ticketNumber,
                distanceMetres: Math.round(n.distanceMetres),
              })),
            },
          });

        await notify(tx, [p.userId], {
          type: 'COMPLAINT_SUBMITTED',
          title: `Complaint ${ticketNumber} received`,
          body: 'Your complaint was recorded and is awaiting review by the municipal team.',
          complaintId,
        });
        const staff = await authoritiesFor(tx, {
          municipalityId: municipality?.id ?? null,
          departmentId: routing.departmentId,
          wardId: ward?.id ?? null,
        });
        await notify(tx, staff, {
          type: 'COMPLAINT_SUBMITTED',
          title: `New complaint ${ticketNumber}`,
          body: `${CATEGORY_LABELS[working.category]} awaiting triage review.`,
          complaintId,
        });
      },
      { timeout: 20_000 },
    );
  } catch (err) {
    await deleteStoredFiles(stored);
    throw err;
  }
  if (merged.current) return {
    deduplicated: true as const,
    masterTicketNumber: merged.current.ticketNumber,
    id: merged.current.id,
    ticketNumber: merged.current.ticketNumber,
  };
  return getComplaintDetail(p, complaintId);
}

export async function getComplaintDetail(p: AuthPrincipal, id: string) {
  await assertComplaintAccess(p, id, 'view');
  const c = await prisma.complaint.findUnique({ where: { id }, include: complaintDetailInclude });
  if (!c) throw notFound('Complaint');
  return toComplaintDetail(c, viewerOf(p));
}

const PRIORITY_SORT: Prisma.ComplaintOrderByWithRelationInput[] = [{ priority: 'asc' }, { slaDueAt: 'asc' }];

export async function listComplaints(p: AuthPrincipal, q: ListComplaintsQuery) {
  const subject = await accessSubject(p);
  const and: Prisma.ComplaintWhereInput[] = [complaintScopeWhere(subject)];
  if (q.stage?.length) and.push({ stage: { in: q.stage } });
  if (q.statusGroup) and.push({ stage: { in: [...STAGE_GROUPS[q.statusGroup]] } });
  if (q.category?.length) and.push({ category: { in: q.category } });
  if (q.priority?.length) and.push({ priority: { in: q.priority } });
  if (q.departmentId) and.push({ departmentId: q.departmentId });
  if (q.wardId) and.push({ wardId: q.wardId });
  if (q.ward)
    and.push({
      OR: [
        { wardName: { equals: q.ward, mode: 'insensitive' } },
        { ward: { name: { equals: q.ward, mode: 'insensitive' } } },
      ],
    });
  if (q.needsReview !== undefined) and.push({ needsReview: q.needsReview });
  if (q.overdue) and.push({ slaDueAt: { lt: new Date() }, resolvedAt: null, stage: { in: OPEN_STAGES } });
  if (q.from) and.push({ submittedAt: { gte: q.from } });
  if (q.to) and.push({ submittedAt: { lte: q.to } });
  if (q.q)
    and.push({
      OR: [
        { ticketNumber: { contains: q.q, mode: 'insensitive' } },
        { title: { contains: q.q, mode: 'insensitive' } },
        { description: { contains: q.q, mode: 'insensitive' } },
        { landmark: { contains: q.q, mode: 'insensitive' } },
      ],
    });
  const where: Prisma.ComplaintWhereInput = { AND: and };
  const orderBy =
    q.sort === 'oldest'
      ? [{ submittedAt: 'asc' as const }]
      : q.sort === 'slaDueAt'
        ? [{ slaDueAt: 'asc' as const }]
        : q.sort === 'priority'
          ? PRIORITY_SORT
          : [{ submittedAt: 'desc' as const }];
  const [rows, total] = await Promise.all([
    prisma.complaint.findMany({
      where,
      include: complaintListInclude,
      orderBy,
      skip: (q.page - 1) * q.pageSize,
      take: q.pageSize,
    }),
    prisma.complaint.count({ where }),
  ]);
  const viewer = viewerOf(p);
  return { items: rows.map((r) => toComplaintSummary(r, viewer)), total };
}

export async function getTimeline(p: AuthPrincipal, id: string) {
  await assertComplaintAccess(p, id, 'view');
  const events = await listEvents(id);
  const staff = viewerOf(p).isStaff;
  return events.map((e) => toTimelineDto(e, staff)).filter((e): e is NonNullable<typeof e> => e !== null);
}

export async function getAuditEvents(p: AuthPrincipal, id: string) {
  await assertComplaintAccess(p, id, 'manage');
  return (await listEvents(id)).map(toAuditEventDto);
}

/**
 * Pre-submission nearby check. Returns minimal, non-identifying information only
 * (ticket number, category, stage, distance) — these are candidates, not duplicates.
 */
export async function duplicateCandidates(q: {
  lat: number;
  lng: number;
  category?: ComplaintCategory | undefined;
  radiusMetres?: number | undefined;
}) {
  const rows = await findNearbyOpen(prisma, {
    lat: q.lat,
    lng: q.lng,
    radiusMetres: q.radiusMetres ?? env.DUPLICATE_RADIUS_METRES,
    sinceDays: env.DUPLICATE_WINDOW_DAYS,
    category: q.category,
    openStages: OPEN_STAGES,
    limit: 10,
  });
  return {
    radiusMetres: q.radiusMetres ?? env.DUPLICATE_RADIUS_METRES,
    windowDays: env.DUPLICATE_WINDOW_DAYS,
    note: 'Nearby unresolved reports are possible duplicates only; staff review decides.',
    candidates: rows.map((r) => ({
      ticketNumber: r.ticketNumber,
      category: CATEGORY_LABELS[r.category],
      categoryCode: r.category,
      stageCode: r.stage,
      distanceMetres: Math.round(r.distanceMetres * 10) / 10,
      submittedAt: r.submittedAt.toISOString(),
    })),
  };
}

/** Citizen adds more photos/audio to their own open complaint. */
export async function addComplaintMedia(p: AuthPrincipal, id: string, files: UploadedFiles | undefined) {
  await assertComplaintAccess(p, id, 'view');
  const c = await prisma.complaint.findUniqueOrThrow({
    where: { id },
    select: { reporterId: true, stage: true },
  });
  if (c.reporterId !== p.userId) throw forbidden('Only the reporter can attach report media');
  if (!OPEN_STAGES.includes(c.stage))
    throw new AppError(409, 'INVALID_TRANSITION', 'Media cannot be added to a closed or rejected complaint');
  const prepared = await prepareUploads(files, { photos: 'REPORT_PHOTO', audio: 'REPORT_AUDIO' });
  if (!prepared.length)
    throw new AppError(400, 'VALIDATION_ERROR', 'No files provided (use fields "photos" and/or "audio")');
  const stored = await storeFiles(id, prepared);
  try {
    await prisma.$transaction(async (tx) => {
      await tx.complaintMedia.createMany({ data: mediaRows(id, p.userId, stored) });
      await recordEvent(tx, {
        complaintId: id,
        actorId: p.userId,
        actorRole: 'CITIZEN',
        eventType: 'MEDIA_ATTACHED',
        changes: { files: stored.map((s) => ({ kind: s.kind, checksum: s.checksumSha256 })) },
      });
    });
  } catch (err) {
    await deleteStoredFiles(stored);
    throw err;
  }
  return getComplaintDetail(p, id);
}
