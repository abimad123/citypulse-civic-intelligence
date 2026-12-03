import type { Tx } from '../../db/prisma.js';
import { prisma } from '../../db/prisma.js';
import type { Prisma } from '../../generated/prisma/client.js';
import type { ActorRole, ComplaintEventType, ComplaintStage } from '../../generated/prisma/enums.js';
import { STAGE_LABELS } from '../../domain/labels.js';

export interface EventInput {
  complaintId: string;
  actorId: string | null;
  actorRole: ActorRole;
  eventType: ComplaintEventType;
  fromStage?: ComplaintStage | null;
  toStage?: ComplaintStage | null;
  reason?: string | null;
  changes?: Prisma.InputJsonValue;
}

/** Append-only: this module only ever inserts (UPDATE/DELETE are blocked by a DB trigger). */
export function recordEvent(tx: Tx, e: EventInput) {
  return tx.complaintEvent.create({
    data: {
      complaintId: e.complaintId,
      actorId: e.actorId,
      actorRole: e.actorRole,
      eventType: e.eventType,
      fromStage: e.fromStage ?? null,
      toStage: e.toStage ?? null,
      reason: e.reason ?? null,
      ...(e.changes !== undefined ? { changes: e.changes } : {}),
    },
  });
}

const eventInclude = { actor: { select: { id: true, name: true, role: true, badgeId: true } } } as const;
type EventRow = Prisma.ComplaintEventGetPayload<{ include: typeof eventInclude }>;

export async function listEvents(complaintId: string): Promise<EventRow[]> {
  return prisma.complaintEvent.findMany({
    where: { complaintId },
    orderBy: { createdAt: 'asc' },
    include: eventInclude,
  });
}

/** Full audit record (staff). Never contains secrets: events store only workflow data. */
export function toAuditEventDto(e: EventRow) {
  return {
    id: e.id,
    eventType: e.eventType,
    actorId: e.actorId,
    actorName: e.actor?.name ?? 'System',
    actorRole: e.actorRole,
    actorBadgeId: e.actor?.badgeId ?? null,
    fromStage: e.fromStage,
    toStage: e.toStage,
    reason: e.reason,
    changes: e.changes,
    createdAt: e.createdAt.toISOString(),
  };
}

const CITIZEN_HIDDEN: ComplaintEventType[] = ['DUPLICATE_CANDIDATES_FOUND', 'DUPLICATE_REVIEWED'];

/** Citizen-safe timeline: hides staff identities and internal-only events. */
export function toTimelineDto(e: EventRow, viewerIsStaff: boolean) {
  if (!viewerIsStaff && CITIZEN_HIDDEN.includes(e.eventType)) return null;
  return {
    id: e.id,
    eventType: e.eventType,
    actor: viewerIsStaff
      ? (e.actor?.name ?? 'System')
      : e.actorRole === 'CITIZEN'
        ? 'You'
        : roleLabel(e.actorRole),
    actorRole: e.actorRole,
    fromStage: e.fromStage,
    toStage: e.toStage,
    toStageLabel: e.toStage ? STAGE_LABELS[e.toStage] : null,
    reason: e.reason,
    createdAt: e.createdAt.toISOString(),
  };
}

function roleLabel(r: ActorRole): string {
  return {
    CITIZEN: 'Citizen',
    AUTHORITY: 'Municipal Officer',
    WORKER: 'Field Crew',
    ADMIN: 'Administrator',
    SYSTEM: 'System',
  }[r];
}

const ACTION_MAP: Partial<Record<ComplaintEventType, 'confirm' | 'override' | 'advance' | 'revert'>> = {
  TRIAGE_CONFIRMED: 'confirm',
  VERIFICATION_APPROVED: 'confirm',
  CITIZEN_CONFIRMED: 'confirm',
  TRIAGE_OVERRIDDEN: 'override',
  DEPARTMENT_CHANGED: 'override',
  VERIFICATION_REJECTED: 'revert',
  CITIZEN_DISPUTED: 'revert',
  COMPLAINT_REOPENED: 'revert',
  COMPLAINT_REJECTED: 'revert',
};

/** Frontend AuditLogEntry shape (frontend/src/types/civic.ts). */
export function toFrontendAuditLog(e: EventRow) {
  return {
    timestamp: e.createdAt.toISOString(),
    actor: e.actor ? `${e.actor.name} (${roleLabel(e.actorRole)})` : 'System',
    action: ACTION_MAP[e.eventType] ?? 'advance',
    previousValue: e.fromStage ? STAGE_LABELS[e.fromStage] : e.eventType,
    newValue: e.toStage ? STAGE_LABELS[e.toStage] : e.eventType,
    reason: e.reason ?? e.eventType,
  };
}
