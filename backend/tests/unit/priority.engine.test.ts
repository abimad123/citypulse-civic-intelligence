import { describe, expect, it } from 'vitest';
import {
  assessPriority,
  levelForScore,
  type PriorityInput,
} from '../../src/modules/priority/priority.engine.js';
import {
  DEFAULT_PRIORITY_POLICY as P,
  PriorityPolicyConfigSchema,
} from '../../src/modules/priority/priority.policy.js';

const base: PriorityInput = {
  category: 'DRAINAGE_PROBLEM',
  openHazard: false,
  trafficBlocked: false,
  nearSchoolOrHospital: false,
  issueDuration: null,
  corroboratingReports: 0,
  classificationConfidence: null,
  classificationSource: 'none',
};
const run = (o: Partial<PriorityInput> = {}) => assessPriority({ ...base, ...o }, P, 'test-v1');

describe('priority engine', () => {
  it('default policy is valid against its schema', () => {
    expect(PriorityPolicyConfigSchema.safeParse(P).success).toBe(true);
  });

  it('maps score thresholds at exact boundaries', () => {
    expect(levelForScore(70, P.thresholds)).toBe('P1_CRITICAL');
    expect(levelForScore(69, P.thresholds)).toBe('P2_HIGH');
    expect(levelForScore(50, P.thresholds)).toBe('P2_HIGH');
    expect(levelForScore(49, P.thresholds)).toBe('P3_MEDIUM');
    expect(levelForScore(30, P.thresholds)).toBe('P3_MEDIUM');
    expect(levelForScore(29, P.thresholds)).toBe('P4_LOW');
  });

  it('returns category-only score with an explanation factor', () => {
    const r = run();
    expect(r.score).toBe(25);
    expect(r.recommendedPriority).toBe('P4_LOW');
    expect(r.factors).toEqual([expect.objectContaining({ key: 'category', points: 25 })]);
    expect(r.rationale).toContain('test-v1');
  });

  it('open hazard is always at least P1 (safety floor) even for low-base categories', () => {
    const r = run({ category: 'GARBAGE_ACCUMULATION', openHazard: true });
    expect(r.score).toBe(60);
    expect(r.recommendedPriority).toBe('P1_CRITICAL');
    expect(r.rationale).toMatch(/safety floor/);
  });

  it('traffic blockage or sensitive location floors at P2', () => {
    expect(run({ category: 'GARBAGE_ACCUMULATION', nearSchoolOrHospital: true }).recommendedPriority).toBe(
      'P2_HIGH',
    );
    expect(run({ category: 'GARBAGE_ACCUMULATION', trafficBlocked: true }).recommendedPriority).toBe(
      'P2_HIGH',
    );
  });

  it('caps corroborating reports so counts cannot dominate', () => {
    const many = run({ corroboratingReports: 50 });
    const corr = many.factors.find((f) => f.key === 'corroboration')!;
    expect(corr.points).toBe(P.factorPoints.corroboratingReportsCap);
    expect(many.recommendedPriority).toBe('P3_MEDIUM');
    expect(run({ corroboratingReports: -3 }).inputSnapshot.corroboratingReports).toBe(0);
  });

  it('low model confidence flags review but never lowers urgency', () => {
    const hi = run({
      category: 'POTHOLE',
      trafficBlocked: true,
      classificationSource: 'model',
      classificationConfidence: 0.95,
    });
    const lo = run({
      category: 'POTHOLE',
      trafficBlocked: true,
      classificationSource: 'model',
      classificationConfidence: 0.2,
    });
    expect(lo.recommendedPriority).toBe(hi.recommendedPriority);
    expect(lo.score).toBe(hi.score);
    expect(lo.reviewReasons).toContain('LOW_CLASSIFICATION_CONFIDENCE');
    expect(hi.reviewReasons).not.toContain('LOW_CLASSIFICATION_CONFIDENCE');
  });

  it('missing classification and unknown category require review', () => {
    const r = run({ category: 'UNKNOWN' });
    expect(r.reviewRequired).toBe(true);
    expect(r.reviewReasons).toEqual(expect.arrayContaining(['CATEGORY_UNKNOWN', 'NO_MODEL_CLASSIFICATION']));
    expect(run({ classificationSource: 'fixture' }).reviewReasons).toContain(
      'FIXTURE_CLASSIFICATION_NOT_A_MODEL',
    );
  });

  it('P1 recommendations are always reviewed under the default policy', () => {
    const r = run({
      category: 'WATER_LEAKAGE',
      openHazard: true,
      classificationSource: 'model',
      classificationConfidence: 0.99,
    });
    expect(r.reviewReasons).toContain('LEVEL_P1_CRITICAL_ALWAYS_REVIEWED');
  });

  it('duration adds documented points', () => {
    expect(run({ issueDuration: 'OVER_A_WEEK' }).score).toBe(25 + P.factorPoints.durationOverAWeek);
    expect(run({ issueDuration: 'TWO_TO_FIVE_DAYS' }).score).toBe(25 + P.factorPoints.durationTwoToFiveDays);
  });

  it('respects an alternative policy configuration', () => {
    const strict = { ...P, thresholds: { P1_CRITICAL: 20, P2_HIGH: 10, P3_MEDIUM: 5 } };
    expect(assessPriority(base, strict, 'strict').recommendedPriority).toBe('P1_CRITICAL');
  });

  it('rejects policies with non-descending thresholds', () => {
    expect(
      PriorityPolicyConfigSchema.safeParse({
        ...P,
        thresholds: { P1_CRITICAL: 10, P2_HIGH: 50, P3_MEDIUM: 30 },
      }).success,
    ).toBe(false);
  });
});
