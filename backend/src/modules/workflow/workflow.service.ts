/**
 * Human-in-the-loop workflow operations. Each operation:
 *   1. checks resource-level access (jurisdiction / reporter / assigned worker),
 *   2. validates the lifecycle transition (403 role, 409 stage),
 *   3. performs the change inside ONE database transaction with an optimistic
 *      `WHERE stage = <expected>` guard (concurrent changes -> 409),
 *   4. appends audit events and in-app notifications in the same transaction.
 */
import { prisma, type Tx } from '../../db/prisma.js';
import type { Prisma } from '../../generated/prisma/client.js';
import type {
  ActorRole,
  ComplaintEventType,
  ComplaintStage,
  UserRole,
} from '../../generated/prisma/enums.js';
import { CATEGORY_LABELS, PRIORITY_LABELS } from '../../domain/labels.js';
import {
  assertTransition,
  type GenericTransitionAction,
  type TransitionAction,
} from '../../domain/lifecycle.js';
import type { AuthPrincipal } from '../../types/auth.js';
import {
  AppError,
  badRequest,
  forbidden,
  invalidTransition,
  notFound,
  unprocessable,
} from '../../utils/errors.js';
import { assertComplaintAccess } from '../access/access.service.js';
import { recordEvent } from '../audit/audit.service.js';
import { authoritiesFor, notify } from '../notifications/notification.service.js';
import { recommendDepartment } from '../routing/routing.engine.js';
import { slaDeadline } from '../sla/sla.policy.js';
import { activeSlaPolicy } from '../policies/policy.service.js';
import { getComplaintDetail } from '../complaints/complaint.service.js';
import type { DispatchCrewInput, HitlTriageInput } from '../complaints/complaint.schemas.js';
import type { ComplaintCategory, PriorityLevel } from '../../generated/prisma/enums.js';

const actorRole = (r: UserRole): ActorRole => r;

/** Moves stage only if still at `from`; otherwise someone else changed it first. */
export async function moveStage(
  tx: Tx,
  complaintId: string,
  from: ComplaintStage,
  to: ComplaintStage,
  extra: Prisma.ComplaintUncheckedUpdateManyInput = {},
): Promise<void> {
  const r = await tx.complaint.updateMany({
    where: { id: complaintId, stage: from },
    data: { ...extra, stage: to },
  });
  if (r.count !== 1) throw invalidTransition('Complaint was modified concurrently; reload and retry');
}

async function loadComplaint(tx: Tx, id: string) {
  const c = await tx.complaint.findUnique({ where: { id } });
  if (!c) throw notFound('Complaint');
  return c;
}

async function transitionWithEvent(
  tx: Tx,
  p: AuthPrincipal,
  complaintId: string,
  action: TransitionAction,
  eventType: ComplaintEventType,
  reason: string | null,
  opts: { extra?: Prisma.ComplaintUncheckedUpdateManyInput; changes?: Prisma.InputJsonValue } = {},
) {
  const c = await loadComplaint(tx, complaintId);
  const to = assertTransition(action, c.stage, p.role);
  await moveStage(tx, complaintId, c.stage, to, opts.extra);
  await recordEvent(tx, {
    complaintId,
    actorId: p.userId,
    actorRole: actorRole(p.role),
    eventType,
    fromStage: c.stage,
    toStage: to,
    reason,
    ...(opts.changes !== undefined ? { changes: opts.changes } : {}),
  });
  return { before: c, to };
}

async function assertDepartmentInMunicipality(tx: Tx, departmentId: string, municipalityId: string | null) {
  const d = await tx.department.findUnique({ where: { id: departmentId } });
  if (!d || !d.isActive) throw unprocessable('Department not found or inactive');
  if (!municipalityId || d.municipalityId !== municipalityId)
    throw unprocessable('Department belongs to a different municipality');
  return d;
}

// ───────────────────────── Triage review ─────────────────────────

export async function confirmTriage(p: AuthPrincipal, id: string, note?: string) {
  await assertComplaintAccess(p, id, 'manage');
  await prisma.$transaction(async (tx) => {
    const c = await loadComplaint(tx, id);
    if (c.category === 'UNKNOWN') throw unprocessable('Category is unknown; use triage override to set it');
    if (!c.departmentId) throw unprocessable('No department recommended; use triage override to choose one');
    const { before } = await transitionWithEvent(
      tx,
      p,
      id,
      'TRIAGE_REVIEW',
      'TRIAGE_CONFIRMED',
      note ?? 'Recommendations confirmed',
      {
        extra: {
          triageReviewState: 'CONFIRMED',
          triageReviewedById: p.userId,
          triageReviewedAt: new Date(),
          needsReview: false,
        },
        changes: { category: c.category, priority: c.priority, departmentId: c.departmentId },
      },
    );
    await notify(tx, [before.reporterId], {
      type: 'COMPLAINT_VERIFIED',
      title: `Complaint ${before.ticketNumber} verified`,
      body: `Verified as ${CATEGORY_LABELS[c.category]} (${PRIORITY_LABELS[c.priority]}).`,
      complaintId: id,
    });
  });
  return getComplaintDetail(p, id);
}

export async function overrideTriage(
  p: AuthPrincipal,
  id: string,
  input: {
    category?: ComplaintCategory | undefined;
    priority?: PriorityLevel | undefined;
    departmentId?: string | undefined;
    reason: string;
  },
) {
  await assertComplaintAccess(p, id, 'manage');
  await prisma.$transaction(async (tx) => {
    const c = await loadComplaint(tx, id);
    const category = input.category ?? c.category;
    if (category === 'UNKNOWN') throw unprocessable('Final category cannot be UNKNOWN');
    const priority = input.priority ?? c.priority;
    let departmentId = c.departmentId;
    let routingNote: string | null = null;
    if (input.departmentId) {
      await assertDepartmentInMunicipality(tx, input.departmentId, c.municipalityId);
      departmentId = input.departmentId;
    } else if (input.category && input.category !== c.category) {
      const rules = c.municipalityId
        ? await tx.routingRule.findMany({
            where: { municipalityId: c.municipalityId, isActive: true },
            include: { department: true },
          })
        : [];
      const r = recommendDepartment({
        category,
        municipalityId: c.municipalityId,
        wardId: c.wardId,
        rules: rules.map((x) => ({
          id: x.id,
          category: x.category,
          wardId: x.wardId,
          departmentId: x.departmentId,
          departmentName: x.department.name,
          isActive: x.isActive,
        })),
      });
      departmentId = r.departmentId;
      routingNote = r.rationale;
    }
    if (!departmentId) throw unprocessable('A department is required; provide departmentId');

    const changes: Record<string, { from: string | null; to: string | null }> = {};
    if (category !== c.category) changes.category = { from: c.category, to: category };
    if (priority !== c.priority) changes.priority = { from: c.priority, to: priority };
    if (departmentId !== c.departmentId) changes.departmentId = { from: c.departmentId, to: departmentId };

    const extra: Prisma.ComplaintUncheckedUpdateManyInput = {
      category,
      priority,
      departmentId,
      triageReviewState: Object.keys(changes).length ? 'OVERRIDDEN' : 'CONFIRMED',
      triageReviewedById: p.userId,
      triageReviewedAt: new Date(),
      needsReview: false,
    };
    if (priority !== c.priority) {
      const sla = await activeSlaPolicy(tx, c.municipalityId);
      extra.slaDueAt = slaDeadline(c.submittedAt, priority, sla.hours);
    }
    const { before } = await transitionWithEvent(
      tx,
      p,
      id,
      'TRIAGE_REVIEW',
      'TRIAGE_OVERRIDDEN',
      input.reason,
      {
        extra,
        changes: { ...changes, ...(routingNote ? { routingNote } : {}) },
      },
    );
    if (changes.departmentId) {
      await recordEvent(tx, {
        complaintId: id,
        actorId: p.userId,
        actorRole: actorRole(p.role),
        eventType: 'DEPARTMENT_CHANGED',
        reason: input.reason,
        changes: changes.departmentId,
      });
    }
    await notify(tx, [before.reporterId], {
      type: 'COMPLAINT_VERIFIED',
      title: `Complaint ${before.ticketNumber} verified`,
      body: `Reviewed by municipal staff: ${CATEGORY_LABELS[category]} (${PRIORITY_LABELS[priority]}).`,
      complaintId: id,
    });
  });
  return getComplaintDetail(p, id);
}

/** Manual department reassignment without changing the lifecycle stage. */
export async function changeDepartment(p: AuthPrincipal, id: string, departmentId: string, reason: string) {
  await assertComplaintAccess(p, id, 'manage');
  await prisma.$transaction(async (tx) => {
    const c = await loadComplaint(tx, id);
    if (['RESOLVED', 'CLOSED', 'REJECTED'].includes(c.stage))
      throw invalidTransition(`Cannot change department in stage ${c.stage}`);
    if (c.stage === 'ASSIGNED_TO_FIELD' || c.stage === 'IN_PROGRESS' || c.stage === 'VERIFICATION_UPLOADED')
      throw invalidTransition('Department cannot change while field work is active; reject or reopen first');
    await assertDepartmentInMunicipality(tx, departmentId, c.municipalityId);
    if (departmentId === c.departmentId) throw badRequest('Complaint is already assigned to this department');
    const r = await tx.complaint.updateMany({ where: { id, stage: c.stage }, data: { departmentId } });
    if (r.count !== 1) throw invalidTransition('Complaint was modified concurrently; reload and retry');
    await recordEvent(tx, {
      complaintId: id,
      actorId: p.userId,
      actorRole: actorRole(p.role),
      eventType: 'DEPARTMENT_CHANGED',
      reason,
      changes: { from: c.departmentId, to: departmentId },
    });
  });
  return getComplaintDetail(p, id);
}

// ───────────────────────── Assignment ─────────────────────────

export async function assignWorker(
  p: AuthPrincipal,
  id: string,
  input: { workerId: string; instructions?: string | undefined; dueAt?: Date | undefined },
) {
  await assertComplaintAccess(p, id, 'manage');
  await prisma.$transaction(async (tx) => {
    const c = await loadComplaint(tx, id);
    if (!c.departmentId || !c.municipalityId) throw unprocessable('Complaint has no confirmed department');
    const worker = await tx.user.findUnique({
      where: { id: input.workerId },
      include: { staffAssignments: { where: { isActive: true } } },
    });
    if (!worker || worker.role !== 'WORKER' || worker.status !== 'ACTIVE')
      throw unprocessable('Worker not found or inactive');
    const eligible = worker.staffAssignments.some(
      (a) =>
        a.municipalityId === c.municipalityId &&
        (a.departmentId === null || a.departmentId === c.departmentId) &&
        (a.wardId === null || a.wardId === c.wardId),
    );
    if (!eligible)
      throw unprocessable("Worker's jurisdiction does not cover this complaint's department/ward");

    await tx.workOrder.updateMany({
      where: { complaintId: id, status: { in: ['ASSIGNED', 'ACCEPTED', 'IN_PROGRESS', 'REWORK_REQUIRED'] } },
      data: { status: 'CANCELLED' },
    });
    const wo = await tx.workOrder.create({
      data: {
        complaintId: id,
        workerId: worker.id,
        assignedById: p.userId,
        instructions: input.instructions ?? null,
        dueAt: input.dueAt ?? c.slaDueAt,
      },
    });
    await transitionWithEvent(
      tx,
      p,
      id,
      'ASSIGN_WORKER',
      'WORKER_ASSIGNED',
      input.instructions ?? 'Assigned to field crew',
      {
        changes: { workerId: worker.id, workerBadgeId: worker.badgeId, workOrderId: wo.id },
      },
    );
    await notify(tx, [worker.id], {
      type: 'WORK_ORDER_ASSIGNED',
      title: `New work order for ${c.ticketNumber}`,
      body: c.title,
      complaintId: id,
    });
    await notify(tx, [c.reporterId], {
      type: 'WORKER_ASSIGNED',
      title: `Field crew assigned to ${c.ticketNumber}`,
      body: 'A field crew has been assigned to your complaint.',
      complaintId: id,
    });
  });
  return getComplaintDetail(p, id);
}

// ───────────────────────── Generic transitions ─────────────────────────

export async function genericTransition(
  p: AuthPrincipal,
  id: string,
  action: GenericTransitionAction,
  reason: string,
) {
  await assertComplaintAccess(p, id, 'manage');
  await prisma.$transaction(async (tx) => {
    const eventType: ComplaintEventType =
      action === 'REJECT_COMPLAINT'
        ? 'COMPLAINT_REJECTED'
        : action === 'REOPEN'
          ? 'COMPLAINT_REOPENED'
          : 'COMPLAINT_CLOSED';
    const extra: Prisma.ComplaintUncheckedUpdateManyInput =
      action === 'CLOSE'
        ? { closedAt: new Date() }
        : action === 'REOPEN'
          ? { closedAt: null, resolvedAt: null }
          : {};
    const { before } = await transitionWithEvent(tx, p, id, action, eventType, reason, { extra });
    const type =
      action === 'REJECT_COMPLAINT'
        ? 'COMPLAINT_REJECTED'
        : action === 'REOPEN'
          ? 'COMPLAINT_REOPENED'
          : 'COMPLAINT_CLOSED';
    await notify(tx, [before.reporterId], {
      type,
      title: `Complaint ${before.ticketNumber}: ${type.replace('COMPLAINT_', '').toLowerCase()}`,
      body: reason,
      complaintId: id,
    });
  });
  return getComplaintDetail(p, id);
}

// ───────────────────────── Resolution verification ─────────────────────────

/** Authority approves or rejects the worker's repair evidence. Workers can never approve. */
export async function reviewVerification(
  p: AuthPrincipal,
  id: string,
  decision: 'APPROVE' | 'REJECT',
  comment?: string,
) {
  await assertComplaintAccess(p, id, 'manage');
  await prisma.$transaction(async (tx) => {
    const wo = await tx.workOrder.findFirst({
      where: { complaintId: id, status: 'SUBMITTED_FOR_VERIFICATION' },
      orderBy: { createdAt: 'desc' },
    });
    if (!wo) throw invalidTransition('No work order is awaiting verification');
    if (wo.workerId === p.userId) throw forbidden('You cannot verify your own work');
    if (decision === 'APPROVE') {
      const evidence = await tx.complaintMedia.count({ where: { workOrderId: wo.id, kind: 'AFTER_PHOTO' } });
      if (evidence === 0) throw unprocessable('Approval requires at least one after-repair photo');
      const now = new Date();
      const { before } = await transitionWithEvent(
        tx,
        p,
        id,
        'APPROVE_RESOLUTION',
        'VERIFICATION_APPROVED',
        comment ?? 'Repair verified',
        {
          extra: { resolvedAt: now },
          changes: { workOrderId: wo.id },
        },
      );
      await tx.workOrder.update({ where: { id: wo.id }, data: { status: 'APPROVED', completedAt: now } });
      await tx.resolutionReview.create({
        data: {
          complaintId: id,
          workOrderId: wo.id,
          reviewerId: p.userId,
          reviewerType: 'AUTHORITY',
          decision: 'APPROVED',
          comment: comment ?? null,
        },
      });
      await notify(tx, [before.reporterId], {
        type: 'COMPLAINT_RESOLVED',
        title: `Complaint ${before.ticketNumber} resolved`,
        body: 'Please confirm the repair or dispute it if the problem remains.',
        complaintId: id,
      });
      await notify(tx, [wo.workerId], {
        type: 'COMPLAINT_RESOLVED',
        title: `Work approved for ${before.ticketNumber}`,
        body: comment ?? 'Repair verified.',
        complaintId: id,
      });
    } else {
      await transitionWithEvent(tx, p, id, 'REJECT_RESOLUTION', 'VERIFICATION_REJECTED', comment ?? null, {
        changes: { workOrderId: wo.id },
      });
      await tx.workOrder.update({ where: { id: wo.id }, data: { status: 'REWORK_REQUIRED' } });
      await tx.resolutionReview.create({
        data: {
          complaintId: id,
          workOrderId: wo.id,
          reviewerId: p.userId,
          reviewerType: 'AUTHORITY',
          decision: 'REJECTED',
          comment: comment ?? null,
        },
      });
      await notify(tx, [wo.workerId], {
        type: 'WORK_ORDER_ASSIGNED',
        title: 'Rework required',
        body: comment ?? 'Evidence rejected.',
        complaintId: id,
      });
    }
  });
  return getComplaintDetail(p, id);
}

/** Reporter confirms the repair (closes) or disputes it (reopens). */
export async function citizenReview(
  p: AuthPrincipal,
  id: string,
  decision: 'CONFIRM' | 'DISPUTE',
  comment?: string,
) {
  await assertComplaintAccess(p, id, 'view');
  await prisma.$transaction(async (tx) => {
    const c = await loadComplaint(tx, id);
    if (c.reporterId !== p.userId) throw forbidden('Only the reporter can review the resolution');
    if (decision === 'CONFIRM') {
      await transitionWithEvent(
        tx,
        p,
        id,
        'CITIZEN_CONFIRM',
        'CITIZEN_CONFIRMED',
        comment ?? 'Citizen confirmed the repair',
        {
          extra: { closedAt: new Date() },
        },
      );
      await tx.resolutionReview.create({
        data: {
          complaintId: id,
          reviewerId: p.userId,
          reviewerType: 'CITIZEN',
          decision: 'CONFIRMED',
          comment: comment ?? null,
        },
      });
      await notify(tx, await authoritiesFor(tx, c), {
        type: 'COMPLAINT_CLOSED',
        title: `${c.ticketNumber} closed by citizen`,
        body: comment ?? 'Repair confirmed.',
        complaintId: id,
      });
    } else {
      await transitionWithEvent(tx, p, id, 'CITIZEN_DISPUTE', 'CITIZEN_DISPUTED', comment ?? null, {
        extra: { resolvedAt: null },
      });
      await tx.resolutionReview.create({
        data: {
          complaintId: id,
          reviewerId: p.userId,
          reviewerType: 'CITIZEN',
          decision: 'DISPUTED',
          comment: comment ?? null,
        },
      });
      await notify(tx, await authoritiesFor(tx, c), {
        type: 'RESOLUTION_DISPUTED',
        title: `Resolution disputed: ${c.ticketNumber}`,
        body: comment ?? 'Citizen disputed the repair.',
        complaintId: id,
      });
    }
  });
  return getComplaintDetail(p, id);
}

// ───────────────────────── Duplicate review ─────────────────────────

export async function reviewDuplicate(
  p: AuthPrincipal,
  id: string,
  candidateId: string,
  decision: 'CONFIRMED_DUPLICATE' | 'NOT_DUPLICATE',
  reason: string,
) {
  await assertComplaintAccess(p, id, 'manage');
  await prisma.$transaction(async (tx) => {
    const cand = await tx.duplicateCandidate.findFirst({ where: { id: candidateId, complaintId: id } });
    if (!cand) throw notFound('Duplicate candidate');
    if (cand.status !== 'PENDING') throw new AppError(409, 'CONFLICT', 'Candidate already reviewed');
    await tx.duplicateCandidate.update({
      where: { id: candidateId },
      data: { status: decision, reviewedById: p.userId, reviewedAt: new Date(), reviewReason: reason },
    });
    await recordEvent(tx, {
      complaintId: id,
      actorId: p.userId,
      actorRole: actorRole(p.role),
      eventType: 'DUPLICATE_REVIEWED',
      reason,
      changes: { candidateComplaintId: cand.candidateComplaintId, decision },
    });
    const pending = await tx.duplicateCandidate.count({ where: { complaintId: id, status: 'PENDING' } });
    if (pending === 0) {
      const c = await loadComplaint(tx, id);
      await tx.complaint.update({
        where: { id },
        data: { reviewReasons: c.reviewReasons.filter((r) => r !== 'DUPLICATE_CANDIDATES_PENDING') },
      });
    }
  });
  return getComplaintDetail(p, id);
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Frontend compatibility adapter for PATCH /complaints/:id/triage.
 * Ignores client-supplied officer identity fields; delegates to confirmTriage / overrideTriage.
 */
export async function hitlTriage(p: AuthPrincipal, id: string, input: HitlTriageInput) {
  if (input.complaintId && input.complaintId !== id) {
    throw badRequest('complaintId in body does not match route parameter id');
  }
  await assertComplaintAccess(p, id, 'manage');
  if (input.decision === 'confirm') {
    const c = await prisma.complaint.findUnique({
      where: { id },
      select: { category: true, priority: true, departmentId: true, department: { select: { name: true } } },
    });
    if (!c) throw notFound('Complaint');
    if (input.category && input.category !== c.category) {
      throw badRequest('Use decision "override" with a reason to change category');
    }
    if (input.priority && input.priority !== c.priority) {
      throw badRequest('Use decision "override" with a reason to change priority');
    }
    if (input.departmentId && input.departmentId !== c.departmentId) {
      throw badRequest('Use decision "override" with a reason to change department');
    }
    if (
      input.department &&
      input.department !== 'Unassigned' &&
      c.department?.name.toLowerCase() !== input.department.toLowerCase()
    ) {
      throw badRequest('Use decision "override" with a reason to change department');
    }
    const note =
      [
        input.reasonCode && input.reasonCode !== 'AI_TRIAGE_CONFIRMED' ? input.reasonCode : undefined,
        input.notes,
        input.reason,
      ]
        .filter(Boolean)
        .join(': ') || undefined;
    return confirmTriage(p, id, note);
  }

  let departmentId = input.departmentId;
  if (!departmentId && input.department && input.department !== 'Unassigned') {
    const c = await prisma.complaint.findUnique({ where: { id }, select: { municipalityId: true } });
    if (!c) throw notFound('Complaint');
    if (!c.municipalityId) throw unprocessable('Complaint is outside any municipality');
    const dept = await prisma.department.findFirst({
      where: {
        municipalityId: c.municipalityId,
        isActive: true,
        OR: [
          { name: { equals: input.department, mode: 'insensitive' } },
          { code: { equals: input.department, mode: 'insensitive' } },
        ],
      },
      select: { id: true },
    });
    if (!dept) throw unprocessable('Department not found or inactive in complaint municipality');
    departmentId = dept.id;
  }
  const effectiveCode =
    input.reasonCode && input.reasonCode !== 'AI_TRIAGE_CONFIRMED' ? input.reasonCode : undefined;
  const reason = input.reason ?? [effectiveCode, input.notes].filter(Boolean).join(': ');
  return overrideTriage(p, id, {
    category: input.category,
    priority: input.priority,
    departmentId,
    reason,
  });
}

/**
 * Frontend compatibility adapter for POST /complaints/:id/dispatch.
 * Resolves crewId (badgeId or UUID) to a worker and delegates to assignWorker.
 */
export async function dispatchCrew(p: AuthPrincipal, id: string, input: DispatchCrewInput) {
  if (input.complaintId && input.complaintId !== id) {
    throw badRequest('complaintId in body does not match route parameter id');
  }
  await assertComplaintAccess(p, id, 'manage');
  let workerId = input.workerId;
  if (!workerId) {
    if (UUID_RE.test(input.crewId!)) {
      workerId = input.crewId!;
    } else {
      const worker = await prisma.user.findUnique({
        where: { badgeId: input.crewId! },
        select: { id: true },
      });
      if (!worker) throw unprocessable('Worker not found or inactive');
      workerId = worker.id;
    }
  }
  return assignWorker(p, id, {
    workerId,
    instructions: input.instructions,
    dueAt: input.dueAt,
  });
}
