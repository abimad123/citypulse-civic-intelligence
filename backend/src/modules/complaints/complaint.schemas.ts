import { z } from 'zod';
import {
  CATEGORY_LABELS,
  DURATION_LABELS,
  PRIORITY_LABELS,
  STAGE_LABELS,
  fromLabelOrCode,
} from '../../domain/labels.js';
import type {
  ComplaintCategory,
  ComplaintStage,
  IssueDuration,
  PriorityLevel,
} from '../../generated/prisma/enums.js';

/** Multipart sends strings; JSON sends booleans. Accept both. */
export const boolish = z.preprocess(
  (v) => (v === 'true' || v === '1' ? true : v === 'false' || v === '0' ? false : v),
  z.boolean(),
);
const optStr = (max: number) =>
  z.preprocess(
    (v) => (typeof v === 'string' && v.trim() === '' ? undefined : v),
    z.string().trim().max(max).optional(),
  );

const enumFromLabels = <T extends string>(labels: Record<T, string>, name: string) =>
  z.string().transform((v, ctx) => {
    const code = fromLabelOrCode(labels, v);
    if (!code) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, message: `Invalid ${name}: ${v}` });
      return z.NEVER;
    }
    return code;
  });

export const categoryInput = enumFromLabels<ComplaintCategory>(CATEGORY_LABELS, 'category');
export const priorityInput = enumFromLabels<PriorityLevel>(PRIORITY_LABELS, 'priority');
export const stageInput = enumFromLabels<ComplaintStage>(STAGE_LABELS, 'stage');
export const durationInput = enumFromLabels<IssueDuration>(DURATION_LABELS, 'issueDuration');

export const uuidParam = z.object({ id: z.string().uuid() });

/**
 * Citizen complaint submission. Deliberately has NO department, priority, stage or
 * reporter fields: those are server-controlled (mass-assignment protection via .strict()).
 * Accepts `lat`/`lng` (frontend naming) or `latitude`/`longitude`.
 */
export const createComplaintSchema = z
  .object({
    title: optStr(160),
    description: z.string().trim().min(10, 'Description must be at least 10 characters').max(4000),
    reportedCategory: categoryInput.optional(),
    lat: z.coerce.number().min(-90).max(90).optional(),
    lng: z.coerce.number().min(-180).max(180).optional(),
    latitude: z.coerce.number().min(-90).max(90).optional(),
    longitude: z.coerce.number().min(-180).max(180).optional(),
    state: optStr(100),
    district: optStr(100),
    city: optStr(150),
    ward: optStr(100),
    pincode: z.preprocess(
      (v) => (v === '' ? undefined : v),
      z
        .string()
        .regex(/^[1-9]\d{5}$/, 'Invalid PIN code')
        .optional(),
    ),
    landmark: optStr(200),
    issueDuration: durationInput.optional(),
    nearSchoolOrHospital: boolish.optional().default(false),
    trafficBlocked: boolish.optional().default(false),
    openHazard: boolish.optional().default(false),
    contactPhone: z.preprocess(
      (v) => (v === '' ? undefined : v),
      z
        .string()
        .regex(/^[6-9]\d{9}$/)
        .optional(),
    ),
    allowCallVerification: boolish.optional().default(false),
    language: optStr(20),
  })
  .strict()
  .transform((v, ctx) => {
    const latitude = v.latitude ?? v.lat;
    const longitude = v.longitude ?? v.lng;
    if (latitude === undefined || longitude === undefined) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, message: 'latitude/longitude (or lat/lng) are required' });
      return z.NEVER;
    }
    if (latitude === 0 && longitude === 0) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'Coordinates (0,0) are not a valid report location',
      });
      return z.NEVER;
    }
    const { lat: _a, lng: _b, latitude: _c, longitude: _d, ...rest } = v;
    return { ...rest, latitude, longitude };
  });
export type CreateComplaintInput = z.infer<typeof createComplaintSchema>;

const csv = <T extends z.ZodTypeAny>(item: T) =>
  z.preprocess(
    (v) =>
      typeof v === 'string'
        ? v
            .split(',')
            .map((s) => s.trim())
            .filter(Boolean)
        : v,
    z.array(item),
  );

export const listComplaintsSchema = z
  .object({
    page: z.coerce.number().int().min(1).default(1),
    pageSize: z.coerce.number().int().min(1).max(100).default(20),
    stage: csv(stageInput).optional(),
    statusGroup: z.enum(['IN_REVIEW', 'FIELD_ACTIVE', 'RESOLVED', 'REJECTED']).optional(),
    category: csv(categoryInput).optional(),
    priority: csv(priorityInput).optional(),
    departmentId: z.string().uuid().optional(),
    wardId: z.string().uuid().optional(),
    ward: z.string().max(100).optional(),
    needsReview: boolish.optional(),
    overdue: boolish.optional(),
    q: z.string().trim().min(1).max(100).optional(),
    from: z.coerce.date().optional(),
    to: z.coerce.date().optional(),
    sort: z.enum(['newest', 'oldest', 'slaDueAt', 'priority']).default('newest'),
  })
  .strict();
export type ListComplaintsQuery = z.infer<typeof listComplaintsSchema>;

export const duplicateCandidatesQuery = z
  .object({
    lat: z.coerce.number().min(-90).max(90),
    lng: z.coerce.number().min(-180).max(180),
    category: categoryInput.optional(),
    radiusMetres: z.coerce.number().min(10).max(1000).optional(),
  })
  .strict();

export const reasonSchema = z
  .string()
  .trim()
  .min(5, 'A reason of at least 5 characters is required')
  .max(1000);

export const confirmTriageSchema = z.object({ note: z.string().trim().max(1000).optional() }).strict();

export const overrideTriageSchema = z
  .object({
    category: categoryInput.optional(),
    priority: priorityInput.optional(),
    departmentId: z.string().uuid().optional(),
    reason: reasonSchema,
  })
  .strict()
  .refine(
    (v) => v.category || v.priority || v.departmentId,
    'At least one of category, priority or departmentId is required',
  );

export const changeDepartmentSchema = z
  .object({ departmentId: z.string().uuid(), reason: reasonSchema })
  .strict();

export const assignSchema = z
  .object({
    workerId: z.string().uuid(),
    instructions: z.string().trim().max(2000).optional(),
    dueAt: z.coerce.date().optional(),
  })
  .strict();

export const transitionSchema = z
  .object({ action: z.enum(['REJECT_COMPLAINT', 'REOPEN', 'CLOSE']), reason: reasonSchema })
  .strict();

export const verificationReviewSchema = z
  .object({ decision: z.enum(['APPROVE', 'REJECT']), comment: z.string().trim().max(2000).optional() })
  .strict()
  .refine((v) => v.decision === 'APPROVE' || (v.comment && v.comment.length >= 5), {
    message: 'A comment of at least 5 characters is required when rejecting',
    path: ['comment'],
  });

export const citizenReviewSchema = z
  .object({ decision: z.enum(['CONFIRM', 'DISPUTE']), comment: z.string().trim().max(2000).optional() })
  .strict()
  .refine((v) => v.decision === 'CONFIRM' || (v.comment && v.comment.length >= 5), {
    message: 'Please describe the problem (at least 5 characters) when disputing',
    path: ['comment'],
  });

export const duplicateReviewSchema = z
  .object({ decision: z.enum(['CONFIRMED_DUPLICATE', 'NOT_DUPLICATE']), reason: reasonSchema })
  .strict();

/**
 * Frontend compatibility schema for PATCH /complaints/:id/triage (`HitlDecisionPayload`).
 * `officerName` and `officerBadgeId` are accepted only for DTO compatibility and are NEVER
 * trusted — actor identity is always derived from the verified JWT + DB user record.
 */
export const hitlTriageSchema = z
  .object({
    complaintId: z.string().uuid().optional(),
    decision: z.enum(['confirm', 'override']),
    category: categoryInput.optional(),
    department: optStr(150),
    departmentId: z.string().uuid().optional(),
    priority: priorityInput.optional(),
    reasonCode: optStr(100),
    notes: optStr(1000),
    reason: optStr(1000),
    officerName: optStr(150),
    officerBadgeId: optStr(64),
  })
  .strict()
  .superRefine((v, ctx) => {
    if (v.decision !== 'override') return;
    const hasField = Boolean(
      v.category || v.priority || v.departmentId || (v.department && v.department !== 'Unassigned'),
    );
    if (!hasField) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'At least one of category, priority, department or departmentId is required for override',
      });
    }
    const effectiveReasonCode =
      v.reasonCode && v.reasonCode !== 'AI_TRIAGE_CONFIRMED' ? v.reasonCode : undefined;
    const combined = v.reason ?? [effectiveReasonCode, v.notes].filter(Boolean).join(': ');
    const parsedReason = reasonSchema.safeParse(combined);
    if (!parsedReason.success) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message:
          parsedReason.error.issues[0]?.message ?? 'An override reason of at least 5 characters is required',
        path: ['reason'],
      });
    }
  });
export type HitlTriageInput = z.infer<typeof hitlTriageSchema>;

/**
 * Frontend compatibility schema for POST /complaints/:id/dispatch (`DispatchCrewPayload`).
 * `officerName` and `officerBadgeId` are accepted only for DTO compatibility and are NEVER trusted.
 */
export const dispatchCrewSchema = z
  .object({
    complaintId: z.string().uuid().optional(),
    crewId: optStr(64),
    workerId: z.string().uuid().optional(),
    instructions: optStr(2000),
    dueAt: z.coerce.date().optional(),
    officerName: optStr(150),
    officerBadgeId: optStr(64),
  })
  .strict()
  .refine((v) => Boolean(v.crewId || v.workerId), {
    message: 'Either crewId or workerId is required',
    path: ['crewId'],
  });
export type DispatchCrewInput = z.infer<typeof dispatchCrewSchema>;

export const addMediaSchema = z.object({}).strict();
