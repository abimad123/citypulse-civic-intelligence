import { describe, expect, it } from 'vitest';
import { recommendDepartment, type RoutingRuleLike } from '../../src/modules/routing/routing.engine.js';
import {
  DEFAULT_SLA_HOURS,
  slaDeadline,
  slaHoursRemaining,
  slaState,
} from '../../src/modules/sla/sla.policy.js';

const rules: RoutingRuleLike[] = [
  {
    id: 'r1',
    category: 'POTHOLE',
    wardId: null,
    departmentId: 'roads',
    departmentName: 'Roads',
    isActive: true,
  },
  {
    id: 'r2',
    category: 'POTHOLE',
    wardId: 'w-special',
    departmentId: 'highways',
    departmentName: 'Highways',
    isActive: true,
  },
  {
    id: 'r3',
    category: 'WATER_LEAKAGE',
    wardId: null,
    departmentId: 'water',
    departmentName: 'Water',
    isActive: false,
  },
];

describe('routing engine', () => {
  it('uses the municipality default rule', () => {
    const r = recommendDepartment({ category: 'POTHOLE', municipalityId: 'm', wardId: 'w-other', rules });
    expect(r).toMatchObject({ departmentId: 'roads', matchedOn: 'MUNICIPALITY_RULE', reviewRequired: false });
  });
  it('prefers a ward-specific rule', () => {
    expect(
      recommendDepartment({ category: 'POTHOLE', municipalityId: 'm', wardId: 'w-special', rules }),
    ).toMatchObject({
      departmentId: 'highways',
      matchedOn: 'WARD_RULE',
    });
  });
  it('never silently routes outside the service area', () => {
    expect(
      recommendDepartment({ category: 'POTHOLE', municipalityId: null, wardId: null, rules }),
    ).toMatchObject({
      departmentId: null,
      reviewReason: 'OUTSIDE_SERVICE_AREA',
    });
  });
  it('ignores inactive rules and requires review', () => {
    expect(
      recommendDepartment({ category: 'WATER_LEAKAGE', municipalityId: 'm', wardId: null, rules })
        .reviewReason,
    ).toBe('NO_ROUTING_RULE');
  });
  it('does not route UNKNOWN categories', () => {
    expect(
      recommendDepartment({ category: 'UNKNOWN', municipalityId: 'm', wardId: null, rules }).reviewReason,
    ).toBe('CATEGORY_UNKNOWN');
  });
});

describe('SLA', () => {
  const t0 = new Date('2026-01-01T00:00:00Z');
  it('computes deadlines per priority', () => {
    expect(slaDeadline(t0, 'P1_CRITICAL', DEFAULT_SLA_HOURS).toISOString()).toBe('2026-01-01T12:00:00.000Z');
    expect(slaDeadline(t0, 'P4_LOW', DEFAULT_SLA_HOURS).toISOString()).toBe('2026-01-04T00:00:00.000Z');
  });
  it('computes remaining (negative when overdue) at read time', () => {
    const due = new Date('2026-01-01T12:00:00Z');
    expect(slaHoursRemaining(due, new Date('2026-01-01T06:00:00Z'))).toBe(6);
    expect(slaHoursRemaining(due, new Date('2026-01-01T15:00:00Z'))).toBe(-3);
    expect(slaHoursRemaining(null)).toBeNull();
  });
  it('reports overdue and met/breached states', () => {
    const due = new Date('2026-01-01T12:00:00Z');
    expect(slaState(due, null, new Date('2026-01-02T00:00:00Z'))).toMatchObject({
      isOverdue: true,
      metSla: null,
    });
    expect(slaState(due, new Date('2026-01-01T11:00:00Z'))).toMatchObject({ isOverdue: false, metSla: true });
    expect(slaState(due, new Date('2026-01-01T13:00:00Z'))).toMatchObject({ metSla: false });
  });
});
