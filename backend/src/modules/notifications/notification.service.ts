import type { Tx } from '../../db/prisma.js';
import { prisma } from '../../db/prisma.js';
import type { NotificationType } from '../../generated/prisma/enums.js';
import { notFound } from '../../utils/errors.js';
import { sendTicketNotificationEmail } from '../../integrations/email/email.service.js';
import { sendPushToUsers } from './push.service.js';
import { logger } from '../../utils/logger.js';

/** Persist in-app alerts and dispatch configured email and push channels. */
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
  if (targets.length > 0) await tx.notification.createMany({
    data: targets.map((userId) => ({
      userId,
      type: n.type,
      title: n.title,
      body: n.body,
      complaintId: n.complaintId ?? null,
    })),
  });
  const users = await tx.user.findMany({ where: { id: { in: unique }, status: 'ACTIVE' }, select: { id: true, email: true, role: true } });
  if (users.length === 0) return;
  const ticket = n.complaintId ? await tx.complaint.findUnique({ where: { id: n.complaintId }, select: { ticketNumber: true } }) : null;
  const tasks = users.map((u) => sendTicketNotificationEmail({
    to: u.email,
    title: n.title,
    body: n.type === 'CHAT_MESSAGE' ? 'A new message is available in the ticket updates panel.' : n.body,
    ticketNumber: ticket?.ticketNumber ?? 'CityPulse ticket',
  }));
  void Promise.allSettled(tasks);
  void Promise.all(users.map((u) => sendPushToUsers([u.id], {
    title: n.title,
    body: n.type === 'CHAT_MESSAGE' ? 'A new message is available in ticket updates.' : n.body,
    url: n.complaintId ? `/${u.role === 'WORKER' ? 'worker' : u.role === 'AUTHORITY' || u.role === 'ADMIN' ? 'authority' : 'citizen'}?ticket=${n.complaintId}` : '/authority',
  }))).catch((err) => logger.warn({ err }, 'Web push delivery could not be queued'));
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
