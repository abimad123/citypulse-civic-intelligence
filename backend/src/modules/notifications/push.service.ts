import { createRequire } from 'node:module';
import { prisma } from '../../db/prisma.js';
import { env } from '../../config/env.js';
import { logger } from '../../utils/logger.js';

const require = createRequire(import.meta.url);
const webpush = require('web-push') as typeof import('web-push');

let ready = false;

function setup() {
  if (ready || !env.VAPID_PUBLIC_KEY || !env.VAPID_PRIVATE_KEY) return false;
  webpush.setVapidDetails(env.VAPID_SUBJECT, env.VAPID_PUBLIC_KEY, env.VAPID_PRIVATE_KEY);
  ready = true;
  return true;
}

export async function savePushSubscription(userId: string, input: { endpoint: string; keys: { p256dh: string; auth: string } }) {
  return prisma.pushSubscription.upsert({
    where: { endpoint: input.endpoint },
    create: { userId, endpoint: input.endpoint, p256dh: input.keys.p256dh, auth: input.keys.auth },
    update: { userId, p256dh: input.keys.p256dh, auth: input.keys.auth },
    select: { id: true },
  });
}

export async function removePushSubscription(userId: string, endpoint: string) {
  await prisma.pushSubscription.deleteMany({ where: { userId, endpoint } });
  return { removed: true };
}

export async function sendPushToUsers(userIds: string[], payload: { title: string; body: string; url: string }) {
  if (!setup() || userIds.length === 0) return;
  const subs = await prisma.pushSubscription.findMany({ where: { userId: { in: [...new Set(userIds)] } } });
  await Promise.allSettled(subs.map(async (sub) => {
    try {
      await webpush.sendNotification({ endpoint: sub.endpoint, keys: { p256dh: sub.p256dh, auth: sub.auth } }, JSON.stringify(payload));
    } catch (err) {
      const status = (err as { statusCode?: number }).statusCode;
      if (status === 404 || status === 410) await prisma.pushSubscription.delete({ where: { id: sub.id } });
      else logger.warn({ err, subscriptionId: sub.id }, 'Web push delivery failed');
    }
  }));
}
