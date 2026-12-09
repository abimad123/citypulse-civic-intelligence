import { prisma, type Tx } from '../../db/prisma.js';
import type { Prisma } from '../../generated/prisma/client.js';
import type { WorkOrderStatus } from '../../generated/prisma/enums.js';
import { CATEGORY_LABELS, PRIORITY_LABELS, STAGE_LABELS } from '../../domain/labels.js';
import type { AuthPrincipal } from '../../types/auth.js';
import { AppError, forbidden, invalidTransition, notFound } from '../../utils/errors.js';
import { accessSubject, complaintScopeWhere } from '../access/access.service.js';
import { recordEvent } from '../audit/audit.service.js';
import { authoritiesFor, notify } from '../notifications/notification.service.js';
import { deleteStoredFiles, storeFiles, toMediaDto } from '../media/media.service.js';
import type { UploadedFiles } from '../media/upload.middleware.js';
import { mediaRows, prepareUploads } from '../complaints/complaint.service.js';
import { moveStage } from '../workflow/workflow.service.js';
import { assertTransition } from '../../domain/lifecycle.js';
import { slaState } from '../sla/sla.policy.js';

const woInclude = {
  complaint: {
    select: {
      id: true,
      ticketNumber: true,
      title: true,
      description: true,
      category: true,
      priority: true,
      stage: true,
      latitude: true,
      longitude: true,
      landmark: true,
      wardName: true,
      city: true,
      slaDueAt: true,
      resolvedAt: true,
      contactPhone: true,
      allowCallVerification: true,
      department: { select: { id: true, name: true } },
    },
  },
  worker: { select: { id: true, name: true, badgeId: true } },
  assignedBy: { select: { id: true, name: true } },
  media: { orderBy: { createdAt: 'asc' } },
} satisfies Prisma.WorkOrderInclude;
type WoRow = Prisma.WorkOrderGetPayload<{ include: typeof woInclude }>;

function toWorkOrderDto(w: WoRow, includeMedia: boolean) {
  const c = w.complaint;
  return {
    id: w.id,
    status: w.status,
    instructions: w.instructions,
    dueAt: w.dueAt?.toISOString() ?? null,
    acceptedAt: w.acceptedAt?.toISOString() ?? null,
    startedAt: w.startedAt?.toISOString() ?? null,
    submittedAt: w.submittedAt?.toISOString() ?? null,
    completedAt: w.completedAt?.toISOString() ?? null,
    completionNotes: w.completionNotes,
    worker: w.worker,
    assignedBy: w.assignedBy,
    createdAt: w.createdAt.toISOString(),
    complaint: {
      id: c.id,
      ticketNumber: c.ticketNumber,
      title: c.title,
      description: c.description,
      category: CATEGORY_LABELS[c.category],
      categoryCode: c.category,
      priority: PRIORITY_LABELS[c.priority],
      priorityCode: c.priority,
      stage: STAGE_LABELS[c.stage],
      stageCode: c.stage,
      lat: c.latitude,
      lng: c.longitude,
      landmark: c.landmark,
      ward: c.wardName,
      city: c.city,
      department: c.department,
      contactPhone: c.allowCallVerification ? c.contactPhone : null,
      ...slaState(c.slaDueAt, c.resolvedAt),
    },
    ...(includeMedia ? { media: w.media.map(toMediaDto) } : {}),
  };
}

async function workOrderScope(p: AuthPrincipal): Promise<Prisma.WorkOrderWhereInput> {
  if (p.role === 'WORKER') return { workerId: p.userId };
  if (p.role === 'AUTHORITY' || p.role === 'ADMIN')
    return { complaint: complaintScopeWhere(await accessSubject(p)) };
  throw forbidden();
}

export async function listWorkOrders(
  p: AuthPrincipal,
  q: { status?: WorkOrderStatus[] | undefined; page: number; pageSize: number },
) {
  const where: Prisma.WorkOrderWhereInput = {
    AND: [await workOrderScope(p), ...(q.status?.length ? [{ status: { in: q.status } }] : [])],
  };
  const [rows, total] = await Promise.all([
    prisma.workOrder.findMany({
      where,
      include: woInclude,
      orderBy: [{ dueAt: 'asc' }, { createdAt: 'desc' }],
      skip: (q.page - 1) * q.pageSize,
      take: q.pageSize,
    }),
    prisma.workOrder.count({ where }),
  ]);
  return { items: rows.map((r) => toWorkOrderDto(r, false)), total };
}

export async function getWorkOrder(p: AuthPrincipal, id: string) {
  const w = await prisma.workOrder.findFirst({
    where: { AND: [{ id }, await workOrderScope(p)] },
    include: woInclude,
  });
  if (!w) throw notFound('Work order');
  return toWorkOrderDto(w, true);
}

/** Loads a work order the calling worker owns (404 otherwise, to avoid leaking ids). */
async function ownWorkOrder(tx: Tx, p: AuthPrincipal, id: string) {
  if (p.role !== 'WORKER') throw forbidden('Only the assigned worker can perform this action');
  const w = await tx.workOrder.findUnique({ where: { id }, include: { complaint: true } });
  if (!w || w.workerId !== p.userId) throw notFound('Work order');
  return w;
}

function requireStatus(current: WorkOrderStatus, allowed: WorkOrderStatus[], action: string) {
  if (!allowed.includes(current)) {
    throw invalidTransition(`Cannot ${action} a work order in status ${current}`, {
      currentStatus: current,
      allowed,
    });
  }
}

export async function acceptWorkOrder(p: AuthPrincipal, id: string) {
  await prisma.$transaction(async (tx) => {
    const w = await ownWorkOrder(tx, p, id);
    requireStatus(w.status, ['ASSIGNED'], 'accept');
    const r = await tx.workOrder.updateMany({
      where: { id, status: 'ASSIGNED' },
      data: { status: 'ACCEPTED', acceptedAt: new Date() },
    });
    if (r.count !== 1) throw invalidTransition('Work order changed concurrently');
    await recordEvent(tx, {
      complaintId: w.complaintId,
      actorId: p.userId,
      actorRole: 'WORKER',
      eventType: 'WORK_ACCEPTED',
      changes: { workOrderId: id },
    });
  });
  return getWorkOrder(p, id);
}

export async function startWorkOrder(p: AuthPrincipal, id: string) {
  await prisma.$transaction(async (tx) => {
    const w = await ownWorkOrder(tx, p, id);
    requireStatus(w.status, ['ACCEPTED'], 'start');
    const to = assertTransition('START_WORK', w.complaint.stage, 'WORKER');
    await moveStage(tx, w.complaintId, w.complaint.stage, to);
    await tx.workOrder.update({ where: { id }, data: { status: 'IN_PROGRESS', startedAt: new Date() } });
    await recordEvent(tx, {
      complaintId: w.complaintId,
      actorId: p.userId,
      actorRole: 'WORKER',
      eventType: 'WORK_STARTED',
      fromStage: w.complaint.stage,
      toStage: to,
      changes: { workOrderId: id },
    });
    await notify(tx, [w.complaint.reporterId], {
      type: 'WORK_STARTED',
      title: `Work started on ${w.complaint.ticketNumber}`,
      body: 'The assigned field crew has started the repair at the reported location.',
      complaintId: w.complaintId,
    });
  });
  return getWorkOrder(p, id);
}

/** Progress note with optional BEFORE/PROGRESS photos (field "photos"). */
export async function addProgress(
  p: AuthPrincipal,
  id: string,
  input: { note: string; photoKind: 'BEFORE' | 'PROGRESS' },
  files: UploadedFiles | undefined,
) {
  const w0 = await prisma.workOrder.findUnique({
    where: { id },
    select: { workerId: true, complaintId: true },
  });
  if (!w0 || w0.workerId !== p.userId || p.role !== 'WORKER') throw notFound('Work order');
  const prepared = await prepareUploads(files, {
    photos: input.photoKind === 'BEFORE' ? 'BEFORE_PHOTO' : 'PROGRESS_PHOTO',
  });
  const stored = await storeFiles(w0.complaintId, prepared);
  try {
    await prisma.$transaction(async (tx) => {
      const w = await ownWorkOrder(tx, p, id);
      requireStatus(w.status, ['ACCEPTED', 'IN_PROGRESS', 'REWORK_REQUIRED'], 'add progress to');
      if (stored.length)
        await tx.complaintMedia.createMany({ data: mediaRows(w.complaintId, p.userId, stored, id) });
      await recordEvent(tx, {
        complaintId: w.complaintId,
        actorId: p.userId,
        actorRole: 'WORKER',
        eventType: 'WORK_PROGRESS',
        reason: input.note,
        changes: { workOrderId: id, photos: stored.length, photoKind: input.photoKind },
      });
    });
  } catch (err) {
    await deleteStoredFiles(stored);
    throw err;
  }
  return getWorkOrder(p, id);
}

/** Worker submits after-repair evidence (field "evidence", ≥1 photo unless already uploaded). */
export async function submitVerification(
  p: AuthPrincipal,
  id: string,
  input: { notes: string },
  files: UploadedFiles | undefined,
) {
  const w0 = await prisma.workOrder.findUnique({
    where: { id },
    select: { workerId: true, complaintId: true },
  });
  if (!w0 || w0.workerId !== p.userId || p.role !== 'WORKER') throw notFound('Work order');
  const prepared = await prepareUploads(files, { evidence: 'AFTER_PHOTO', photos: 'AFTER_PHOTO' });
  const stored = await storeFiles(w0.complaintId, prepared);
  try {
    await prisma.$transaction(async (tx) => {
      const w = await ownWorkOrder(tx, p, id);
      requireStatus(w.status, ['IN_PROGRESS', 'REWORK_REQUIRED'], 'submit verification for');
      if (stored.length)
        await tx.complaintMedia.createMany({ data: mediaRows(w.complaintId, p.userId, stored, id) });
      const afterCount = await tx.complaintMedia.count({ where: { workOrderId: id, kind: 'AFTER_PHOTO' } });
      if (afterCount === 0)
        throw new AppError(
          422,
          'UNPROCESSABLE',
          'At least one after-repair photo is required (field "evidence")',
        );
      const to = assertTransition('SUBMIT_VERIFICATION', w.complaint.stage, 'WORKER');
      await moveStage(tx, w.complaintId, w.complaint.stage, to);
      await tx.workOrder.update({
        where: { id },
        data: { status: 'SUBMITTED_FOR_VERIFICATION', submittedAt: new Date(), completionNotes: input.notes },
      });
      await recordEvent(tx, {
        complaintId: w.complaintId,
        actorId: p.userId,
        actorRole: 'WORKER',
        eventType: 'VERIFICATION_SUBMITTED',
        fromStage: w.complaint.stage,
        toStage: to,
        reason: input.notes,
        changes: { workOrderId: id, afterPhotos: afterCount },
      });
      await notify(tx, [...new Set([...await authoritiesFor(tx, w.complaint), w.complaint.reporterId])], {
        type: 'VERIFICATION_SUBMITTED',
        title: `Repair evidence submitted: ${w.complaint.ticketNumber}`,
        body: input.notes,
        complaintId: w.complaintId,
      });
    });
  } catch (err) {
    await deleteStoredFiles(stored);
    throw err;
  }
  return getWorkOrder(p, id);
}
