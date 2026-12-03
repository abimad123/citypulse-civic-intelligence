/**
 * Mapping between canonical API/DB enum codes and the human-readable labels used by
 * the existing React frontend (frontend/src/types/civic.ts and types/auth.ts).
 * Responses carry BOTH, e.g. { category: 'Pothole', categoryCode: 'POTHOLE' }, so the
 * current frontend keeps working while new code can rely on stable codes.
 */
import type {
  ComplaintCategory,
  ComplaintStage,
  IssueDuration,
  PreferredLanguage,
  PriorityLevel,
  UserRole,
} from '../generated/prisma/enums.js';

export const CATEGORY_LABELS: Record<ComplaintCategory, string> = {
  POTHOLE: 'Pothole',
  GARBAGE_ACCUMULATION: 'Garbage Accumulation',
  DAMAGED_STREETLIGHT: 'Damaged Streetlight',
  WATER_LEAKAGE: 'Water Leakage',
  DRAINAGE_PROBLEM: 'Drainage Problem',
  UNKNOWN: 'Unclassified',
};

export const PRIORITY_LABELS: Record<PriorityLevel, string> = {
  P1_CRITICAL: 'P1 Critical',
  P2_HIGH: 'P2 High',
  P3_MEDIUM: 'P3 Medium',
  P4_LOW: 'P4 Low',
};

/** Frontend TicketStage labels; REJECTED and REOPENED are backend extensions. */
export const STAGE_LABELS: Record<ComplaintStage, string> = {
  SUBMITTED: 'Submitted',
  AI_ANALYZED: 'AI Analyzed',
  AUTHORITY_VERIFIED: 'Authority Verified',
  ASSIGNED_TO_FIELD: 'Assigned to Field',
  IN_PROGRESS: 'In Progress',
  VERIFICATION_UPLOADED: 'Verification Uploaded',
  RESOLVED: 'Resolved',
  CLOSED: 'Closed',
  REJECTED: 'Rejected',
  REOPENED: 'Reopened',
};

export const DURATION_LABELS: Record<IssueDuration, string> = {
  TODAY: 'Today',
  TWO_TO_FIVE_DAYS: '2–5 Days',
  OVER_A_WEEK: '1+ Week',
};

export const LANGUAGE_LABELS: Record<
  PreferredLanguage,
  'English' | 'Hindi' | 'Punjabi' | 'Malayalam' | 'Tamil' | 'Marathi' | 'Hinglish'
> = {
  ENGLISH: 'English',
  HINDI: 'Hindi',
  PUNJABI: 'Punjabi',
  MALAYALAM: 'Malayalam',
  TAMIL: 'Tamil',
  MARATHI: 'Marathi',
  HINGLISH: 'Hinglish',
};

/** Frontend UserRole is lowercase ('citizen' | 'authority' | 'worker'); 'admin' is a backend extension. */
export const ROLE_TO_FRONTEND: Record<UserRole, 'citizen' | 'authority' | 'worker' | 'admin'> = {
  CITIZEN: 'citizen',
  AUTHORITY: 'authority',
  WORKER: 'worker',
  ADMIN: 'admin',
};

/** Frontend "statusFilter" groups used in CitizenPortal.tsx. */
export const STAGE_GROUPS = {
  IN_REVIEW: ['SUBMITTED', 'AI_ANALYZED', 'REOPENED'],
  FIELD_ACTIVE: ['AUTHORITY_VERIFIED', 'ASSIGNED_TO_FIELD', 'IN_PROGRESS', 'VERIFICATION_UPLOADED'],
  RESOLVED: ['RESOLVED', 'CLOSED'],
  REJECTED: ['REJECTED'],
} as const satisfies Record<string, readonly ComplaintStage[]>;

export const OPEN_STAGES: ComplaintStage[] = [
  'SUBMITTED',
  'AI_ANALYZED',
  'AUTHORITY_VERIFIED',
  'ASSIGNED_TO_FIELD',
  'IN_PROGRESS',
  'VERIFICATION_UPLOADED',
  'REOPENED',
];

/** Inverse lookup helper: accepts either a code or a frontend label. */
export function fromLabelOrCode<T extends string>(labels: Record<T, string>, input: string): T | undefined {
  if (input in labels) return input as T;
  const lower = input.trim().toLowerCase();
  return (Object.keys(labels) as T[]).find((k) => labels[k].toLowerCase() === lower);
}
