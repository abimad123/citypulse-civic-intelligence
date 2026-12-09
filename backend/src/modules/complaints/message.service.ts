import type { AuthPrincipal } from '../../types/auth.js';
import { prisma } from '../../db/prisma.js';
import type { Tx } from '../../db/prisma.js';
import { AppError, notFound } from '../../utils/errors.js';
import { notify } from '../notifications/notification.service.js';

async function access(tx: Tx, p: AuthPrincipal, id: string) {
  const c = await tx.complaint.findUnique({
    where: { id },
    select: { id: true, reporterId: true, ticketNumber: true, workOrders: { orderBy: { createdAt: 'desc' }, take: 1, select: { workerId: true } } },
  });
  if (!c) throw notFound('Complaint');
  const workerId = c.workOrders[0]?.workerId;
  if (p.role === 'CITIZEN' && p.userId === c.reporterId) return { c, recipientId: workerId ?? null };
  if (p.role === 'WORKER' && p.userId === workerId) return { c, recipientId: c.reporterId };
  throw new AppError(403, 'FORBIDDEN', 'Ticket chat is available to the reporting citizen and assigned field worker');
}

export async function listTicketMessages(p: AuthPrincipal, id: string) {
  return prisma.$transaction(async (tx) => {
    await access(tx, p, id);
    const rows = await tx.complaintMessage.findMany({ where: { complaintId: id }, orderBy: { createdAt: 'asc' }, take: 300 });
    return rows.map((m) => ({ id: m.id, senderId: m.senderId, senderRole: m.senderRole, senderName: m.senderName, text: m.text, timestamp: m.createdAt.toISOString() }));
  });
}

export async function sendTicketMessage(p: AuthPrincipal, id: string, text: string) {
  return prisma.$transaction(async (tx) => {
    const { c, recipientId } = await access(tx, p, id);
    const row = await tx.complaintMessage.create({ data: { complaintId: id, senderId: p.userId, senderRole: p.role, senderName: p.name, text } });
    if (recipientId) await notify(tx, [recipientId], { type: 'CHAT_MESSAGE', title: `New message on ${c.ticketNumber}`, body: 'A participant sent a new ticket message.', complaintId: id });
    return { id: row.id, senderId: row.senderId, senderRole: row.senderRole, senderName: row.senderName, text: row.text, timestamp: row.createdAt.toISOString() };
  });
}
