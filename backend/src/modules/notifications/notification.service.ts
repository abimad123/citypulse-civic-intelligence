import type { Tx } from '../../db/prisma.js';
import { prisma } from '../../db/prisma.js';
import type { NotificationType } from '../../generated/prisma/enums.js';
import { notFound } from '../../utils/errors.js';

/**
 * Persistent IN-APP notifications only. Email/SMS/WhatsApp delivery is NOT implemented;
 * the smsWhatsappAlerts preference is stored for a future integration.
 */
export async function notify(
  tx: Tx,
  userIds: string[],
  n: { type: NotificationType; title: string; body: string; complaintId?: string },
): Promise<void> {
  const unique = [...new Set(userIds)];
  if (unique.length === 0) return;
  const optedOut = await tx.userPreference.findMany({
    where: { userId: { in: unique }, inAppNotifications: false },
    select: { userId: true },
  });
  const skip = new Set(optedOut.map((o) => o.userId));
  const targets = unique.filter((id) => !skip.has(id));
  if (targets.length === 0) return;
  await tx.notification.createMany({
    data: targets.map((userId) => ({
      userId,
      type: n.type,
      title: n.title,
      body: n.body,
      complaintId: n.complaintId ?? null,
    })),
  });
}

/** Authorities whose jurisdiction covers a complaint (for staff-facing notifications). */
export async function authoritiesFor(
  tx: Tx,
  c: { municipalityId: string | null; departmentId: string | null; wardId: string | null },
): Promise<string[]> {
  if (!c.municipalityId) return [];
  const rows = await tx.staffAssignment.findMany({
    where: {
      isActive: true,
      municipalityId: c.municipalityId,
      user: { role: 'AUTHORITY', status: 'ACTIVE' },
      AND: [
        { OR: [{ departmentId: null }, ...(c.departmentId ? [{ departmentId: c.departmentId }] : [])] },
        { OR: [{ wardId: null }, ...(c.wardId ? [{ wardId: c.wardId }] : [])] },
      ],
    },
    select: { userId: true },
  });
  return rows.map((r) => r.userId);
}

export async function listNotifications(
  userId: string,
  opts: { unreadOnly: boolean; page: number; pageSize: number },
) {
  const where = { userId, ...(opts.unreadOnly ? { readAt: null } : {}) };
  const [items, total] = await Promise.all([
    prisma.notification.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      skip: (opts.page - 1) * opts.pageSize,
      take: opts.pageSize,
      include: { complaint: { select: { ticketNumber: true } } },
    }),
    prisma.notification.count({ where }),
  ]);
  return {
    items: items.map((n) => ({
      id: n.id,
      type: n.type,
      title: n.title,
      body: n.body,
      complaintId: n.complaintId,
      ticketNumber: n.complaint?.ticketNumber ?? null,
      readAt: n.readAt?.toISOString() ?? null,
      createdAt: n.createdAt.toISOString(),
    })),
    total,
  };
}

export const unreadCount = (userId: string) => prisma.notification.count({ where: { userId, readAt: null } });

export async function markRead(userId: string, id: string) {
  const n = await prisma.notification.findFirst({ where: { id, userId } });
  if (!n) throw notFound('Notification');
  if (!n.readAt) await prisma.notification.update({ where: { id }, data: { readAt: new Date() } });
  return { id, readAt: (n.readAt ?? new Date()).toISOString() };
}

export async function markAllRead(userId: string) {
  const r = await prisma.notification.updateMany({
    where: { userId, readAt: null },
    data: { readAt: new Date() },
  });
  return { updated: r.count };
}
