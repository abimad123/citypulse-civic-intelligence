import type { RequestHandler } from 'express';
import { Prisma } from '../generated/prisma/client.js';
import { prisma } from '../db/prisma.js';
import { AppError, badRequest } from '../utils/errors.js';
import { sha256Hex, stableStringify } from '../utils/crypto.js';
import { logger } from '../utils/logger.js';

const KEY_RE = /^[A-Za-z0-9_-]{8,100}$/;

/**
 * Optional `Idempotency-Key` support for state-changing requests (must run after
 * authenticate and after multipart parsing).
 *  - same user + key + same request  -> replays the stored response (Idempotent-Replayed: true)
 *  - same key, different request     -> 422
 *  - same key while first is running -> 409
 *  - 5xx responses are not stored, so the client may retry.
 */
export const idempotent: RequestHandler = async (req, res, next) => {
  const key = req.header('Idempotency-Key');
  if (!key) return next();
  if (!KEY_RE.test(key)) throw badRequest('Idempotency-Key must be 8–100 characters [A-Za-z0-9_-]');
  const userId = req.auth!.userId;
  const files =
    req.files && !Array.isArray(req.files)
      ? Object.fromEntries(
          Object.entries(req.files).map(([f, list]) => [f, list.map((x) => sha256Hex(x.buffer))]),
        )
      : null;
  const requestHash = sha256Hex(stableStringify({ body: req.body ?? null, files }));
  const path = req.originalUrl.split('?')[0]!;

  let recordId: string;
  try {
    const rec = await prisma.idempotencyKey.create({
      data: { userId, key, method: req.method, path, requestHash },
    });
    recordId = rec.id;
  } catch (err) {
    if (!(err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002')) throw err;
    const existing = await prisma.idempotencyKey.findUnique({ where: { userId_key: { userId, key } } });
    if (!existing) throw new AppError(409, 'IDEMPOTENCY_CONFLICT', 'Idempotency key race; retry');
    if (existing.path !== path || existing.method !== req.method || existing.requestHash !== requestHash) {
      throw new AppError(
        422,
        'IDEMPOTENCY_CONFLICT',
        'Idempotency-Key was already used with a different request',
      );
    }
    if (existing.responseStatus === null)
      throw new AppError(
        409,
        'IDEMPOTENCY_CONFLICT',
        'A request with this Idempotency-Key is still in progress',
      );
    res.setHeader('Idempotent-Replayed', 'true');
    res.status(existing.responseStatus).json(existing.responseBody);
    return;
  }

  const originalJson = res.json.bind(res);
  res.json = (body: unknown) => {
    const status = res.statusCode;
    const op =
      status >= 500
        ? prisma.idempotencyKey.delete({ where: { id: recordId } })
        : prisma.idempotencyKey.update({
            where: { id: recordId },
            data: { responseStatus: status, responseBody: body as Prisma.InputJsonValue },
          });
    op.catch((e: unknown) => logger.warn({ err: e }, 'Failed to persist idempotency record'));
    return originalJson(body);
  };
  next();
};
