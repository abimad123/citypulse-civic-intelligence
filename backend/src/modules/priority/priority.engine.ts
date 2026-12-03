/**
 * Explainable, deterministic priority recommendation engine.
 *
 * score = categoryBase + Σ(contextual factor points) + min(corroborating × each, cap)
 * level = first threshold the score reaches (P1 ≥ P2 ≥ P3, otherwise P4),
 *         then raised (never lowered) by safety floors.
 *
 * Design rules (from the project brief and the reviewed literature):
 *  - Classification confidence NEVER lowers urgency; low/absent confidence only flags review.
 *  - Corroborating nearby reports add a small, capped amount: report counts reflect reporting
 *    behaviour as much as infrastructure need, so they must not dominate the score.
 *  - Every contribution is returned as a factor with points and a human-readable reason.
 */
import type { ComplaintCategory, IssueDuration, PriorityLevel } from '../../generated/prisma/enums.js';
import { CATEGORY_LABELS, PRIORITY_LABELS } from '../../domain/labels.js';
import type { PriorityPolicyConfig } from './priority.policy.js';

export interface PriorityInput {
  category: ComplaintCategory;
  openHazard: boolean;
  trafficBlocked: boolean;
  nearSchoolOrHospital: boolean;
  issueDuration?: IssueDuration | null | undefined;
  corroboratingReports: number;
  /** Classification confidence from a real model, or null when none is available. */
  classificationConfidence: number | null;
  classificationSource: 'model' | 'fixture' | 'none' | 'human';
}

export interface PriorityFactor {
  key: string;
  label: string;
  points: number;
  detail: string;
}

export interface PriorityAssessmentResult {
  recommendedPriority: PriorityLevel;
  score: number;
  factors: PriorityFactor[];
  rationale: string;
  reviewRequired: boolean;
  reviewReasons: string[];
  policyVersion: string;
  inputSnapshot: PriorityInput;
}

const ORDER: PriorityLevel[] = ['P4_LOW', 'P3_MEDIUM', 'P2_HIGH', 'P1_CRITICAL'];
const rank = (p: PriorityLevel) => ORDER.indexOf(p);
export const maxPriority = (a: PriorityLevel, b: PriorityLevel): PriorityLevel =>
  rank(a) >= rank(b) ? a : b;

export function levelForScore(score: number, t: PriorityPolicyConfig['thresholds']): PriorityLevel {
  if (score >= t.P1_CRITICAL) return 'P1_CRITICAL';
  if (score >= t.P2_HIGH) return 'P2_HIGH';
  if (score >= t.P3_MEDIUM) return 'P3_MEDIUM';
  return 'P4_LOW';
}

export function assessPriority(
  input: PriorityInput,
  policy: PriorityPolicyConfig,
  policyVersion: string,
): PriorityAssessmentResult {
  const f = policy.factorPoints;
  const factors: PriorityFactor[] = [];
  const add = (key: string, label: string, pts: number, detail: string) => {
    if (pts > 0 || key === 'category') factors.push({ key, label, points: pts, detail });
  };

  add(
    'category',
    'Issue category',
    policy.categoryBasePoints[input.category],
    `Base points for ${CATEGORY_LABELS[input.category]}`,
  );
  if (input.openHazard)
    add('openHazard', 'Open public-safety hazard', f.openHazard, 'Reporter indicated an immediate hazard');
  if (input.trafficBlocked)
    add('trafficBlocked', 'Traffic obstruction', f.trafficBlocked, 'Reporter indicated traffic is blocked');
  if (input.nearSchoolOrHospital)
    add(
      'nearSchoolOrHospital',
      'Sensitive location',
      f.nearSchoolOrHospital,
      'Reported near a school or hospital',
    );
  if (input.issueDuration === 'TWO_TO_FIVE_DAYS')
    add('duration', 'Issue duration', f.durationTwoToFiveDays, 'Issue reported as persisting 2–5 days');
  if (input.issueDuration === 'OVER_A_WEEK')
    add('duration', 'Issue duration', f.durationOverAWeek, 'Issue reported as persisting over a week');

  const corroborating = Math.max(0, Math.floor(input.corroboratingReports));
  if (corroborating > 0) {
    const pts = Math.min(corroborating * f.corroboratingReportEach, f.corroboratingReportsCap);
    add(
      'corroboration',
      'Nearby open reports',
      pts,
      `${corroborating} unresolved same-category report(s) nearby (capped at ${f.corroboratingReportsCap} points; counts are not treated as proof of greater need)`,
    );
  }

  const score = factors.reduce((s, x) => s + x.points, 0);
  let level = levelForScore(score, policy.thresholds);
  const notes: string[] = [`Score ${score} maps to ${PRIORITY_LABELS[level]} under policy ${policyVersion}.`];

  if (input.openHazard && rank(level) < rank(policy.safety.openHazardMinimum)) {
    level = policy.safety.openHazardMinimum;
    notes.push(`Raised to ${PRIORITY_LABELS[level]} by the open-hazard safety floor.`);
  }
  if (
    (input.trafficBlocked || input.nearSchoolOrHospital) &&
    rank(level) < rank(policy.safety.contextualRiskMinimum)
  ) {
    level = policy.safety.contextualRiskMinimum;
    notes.push(`Raised to ${PRIORITY_LABELS[level]} by the contextual-risk safety floor.`);
  }

  const reviewReasons: string[] = [];
  if (input.category === 'UNKNOWN') reviewReasons.push('CATEGORY_UNKNOWN');
  if (input.classificationSource === 'none') reviewReasons.push('NO_MODEL_CLASSIFICATION');
  if (input.classificationSource === 'fixture') reviewReasons.push('FIXTURE_CLASSIFICATION_NOT_A_MODEL');
  if (
    input.classificationSource === 'model' &&
    (input.classificationConfidence === null ||
      input.classificationConfidence < policy.review.lowConfidenceThreshold)
  ) {
    reviewReasons.push('LOW_CLASSIFICATION_CONFIDENCE');
    notes.push('Low classification confidence flags this for review; it does not reduce urgency.');
  }
  if (policy.review.alwaysReviewLevels.includes(level)) reviewReasons.push(`LEVEL_${level}_ALWAYS_REVIEWED`);

  return {
    recommendedPriority: level,
    score,
    factors,
    rationale: notes.join(' '),
    reviewRequired: reviewReasons.length > 0,
    reviewReasons,
    policyVersion,
    inputSnapshot: { ...input, corroboratingReports: corroborating },
  };
}
