import type { RequestHandler } from 'express';
import type { ZodTypeAny, z } from 'zod';
import { badRequest } from '../utils/errors.js';

/** Validates and returns typed request input. Unknown keys are stripped (mass-assignment guard). */
export function parse<S extends ZodTypeAny>(schema: S, input: unknown): z.infer<S> {
  const result = schema.safeParse(input);
  if (!result.success) {
    throw badRequest(
      'Request validation failed',
      result.error.issues.map((i) => ({ path: i.path.join('.'), message: i.message })),
    );
  }
  return result.data as z.infer<S>;
}

/** Route-level guard for path params (e.g. UUID ids). */
export function validateParams(schema: ZodTypeAny): RequestHandler {
  return (req, _res, next) => {
    parse(schema, req.params);
    next();
  };
}
