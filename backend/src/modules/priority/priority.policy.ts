import { z } from 'zod';

const points = z.number().min(0).max(100);

/**
 * Priority policy configuration (stored in PriorityPolicy.config, versioned).
 * ALL weights and thresholds below are UNVALIDATED DEVELOPMENT DEFAULTS chosen for a
 * demonstrable prototype. They are not derived from data, municipal standards or
 * stakeholder studies and must be calibrated before any real use.
 */
export const PriorityPolicyConfigSchema = z
  .object({
    categoryBasePoints: z.object({
      POTHOLE: points,
      GARBAGE_ACCUMULATION: points,
      DAMAGED_STREETLIGHT: points,
      WATER_LEAKAGE: points,
      DRAINAGE_PROBLEM: points,
      UNKNOWN: points,
    }),
    factorPoints: z.object({
      openHazard: points,
      trafficBlocked: points,
      nearSchoolOrHospital: points,
      durationTwoToFiveDays: points,
      durationOverAWeek: points,
      corroboratingReportEach: points,
      corroboratingReportsCap: points,
    }),
    thresholds: z
      .object({ P1_CRITICAL: points, P2_HIGH: points, P3_MEDIUM: points })
      .refine(
        (t) => t.P1_CRITICAL > t.P2_HIGH && t.P2_HIGH > t.P3_MEDIUM,
        'thresholds must be strictly descending',
      ),
    safety: z.object({
      /** An explicitly reported open hazard can never be recommended below this level. */
      openHazardMinimum: z.enum(['P1_CRITICAL', 'P2_HIGH', 'P3_MEDIUM', 'P4_LOW']),
      /** Traffic blockage or sensitive-location proximity floor. */
      contextualRiskMinimum: z.enum(['P1_CRITICAL', 'P2_HIGH', 'P3_MEDIUM', 'P4_LOW']),
    }),
    review: z.object({
      lowConfidenceThreshold: z.number().min(0).max(1),
      alwaysReviewLevels: z.array(z.enum(['P1_CRITICAL', 'P2_HIGH', 'P3_MEDIUM', 'P4_LOW'])),
    }),
  })
  .strict();

export type PriorityPolicyConfig = z.infer<typeof PriorityPolicyConfigSchema>;

export const DEFAULT_PRIORITY_POLICY_VERSION = 'dev-default-v1';

export const DEFAULT_PRIORITY_POLICY: PriorityPolicyConfig = {
  categoryBasePoints: {
    POTHOLE: 30,
    GARBAGE_ACCUMULATION: 20,
    DAMAGED_STREETLIGHT: 20,
    WATER_LEAKAGE: 30,
    DRAINAGE_PROBLEM: 25,
    UNKNOWN: 20,
  },
  factorPoints: {
    openHazard: 40,
    trafficBlocked: 20,
    nearSchoolOrHospital: 15,
    durationTwoToFiveDays: 5,
    durationOverAWeek: 10,
    corroboratingReportEach: 3,
    corroboratingReportsCap: 9,
  },
  thresholds: { P1_CRITICAL: 70, P2_HIGH: 50, P3_MEDIUM: 30 },
  safety: { openHazardMinimum: 'P1_CRITICAL', contextualRiskMinimum: 'P2_HIGH' },
  review: { lowConfidenceThreshold: 0.6, alwaysReviewLevels: ['P1_CRITICAL'] },
};
