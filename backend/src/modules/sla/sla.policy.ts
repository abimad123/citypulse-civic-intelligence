import { z } from 'zod';
import type { PriorityLevel } from '../../generated/prisma/enums.js';

/**
 * SLA hours per priority. DEMONSTRATION VALUES ONLY — not official municipal service
 * guarantees. Loosely aligned with the hours used in the frontend prototype.
 */
export const SlaHoursSchema = z
  .object({
    P1_CRITICAL: z
      .number()
      .int()
      .min(1)
      .max(24 * 90),
    P2_HIGH: z
      .number()
      .int()
      .min(1)
      .max(24 * 90),
    P3_MEDIUM: z
      .number()
      .int()
      .min(1)
      .max(24 * 90),
    P4_LOW: z
      .number()
      .int()
      .min(1)
      .max(24 * 90),
  })
  .strict();
export type SlaHours = z.infer<typeof SlaHoursSchema>;

export const DEFAULT_SLA_VERSION = 'demo-sla-v1';
export const DEFAULT_SLA_HOURS: SlaHours = { P1_CRITICAL: 12, P2_HIGH: 24, P3_MEDIUM: 48, P4_LOW: 72 };

export function slaDeadline(submittedAt: Date, priority: PriorityLevel, hours: SlaHours): Date {
  return new Date(submittedAt.getTime() + hours[priority] * 3_600_000);
}

/** Remaining hours (negative when overdue), computed at read time — never stored. */
export function slaHoursRemaining(dueAt: Date | null, now = new Date()): number | null {
  if (!dueAt) return null;
  return Math.round(((dueAt.getTime() - now.getTime()) / 3_600_000) * 10) / 10;
}

export interface SlaState {
  slaDueAt: string | null;
  slaHoursRemaining: number | null;
  isOverdue: boolean;
  /** For completed complaints: whether resolution happened by the deadline. */
  metSla: boolean | null;
}

export function slaState(dueAt: Date | null, resolvedAt: Date | null, now = new Date()): SlaState {
  if (!dueAt) return { slaDueAt: null, slaHoursRemaining: null, isOverdue: false, metSla: null };
  if (resolvedAt) {
    return {
      slaDueAt: dueAt.toISOString(),
      slaHoursRemaining: 0,
      isOverdue: false,
      metSla: resolvedAt <= dueAt,
    };
  }
  const remaining = slaHoursRemaining(dueAt, now)!;
  return {
    slaDueAt: dueAt.toISOString(),
    slaHoursRemaining: remaining,
    isOverdue: remaining < 0,
    metSla: null,
  };
}
