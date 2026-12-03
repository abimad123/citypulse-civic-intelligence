import { describe, expect, it } from 'vitest';
import {
  assertTransition,
  availableActions,
  canTransition,
  TRANSITIONS,
} from '../../src/domain/lifecycle.js';
import {
  canManageComplaint,
  canViewComplaint,
  workerCoversComplaint,
  workerVisibleToSubject,
  type AccessSubject,
  type ComplaintScopeFacts,
} from '../../src/modules/access/access.policy.js';
import type { AppError } from '../../src/utils/errors.js';

const statusOf = (fn: () => unknown) => {
  try {
    fn();
    return 0;
  } catch (e) {
    return (e as AppError).status;
  }
};

describe('lifecycle state machine', () => {
  it('follows the happy path', () => {
    expect(assertTransition('TRIAGE_REVIEW', 'AI_ANALYZED', 'AUTHORITY')).toBe('AUTHORITY_VERIFIED');
    expect(assertTransition('TRIAGE_REVIEW', 'SUBMITTED', 'AUTHORITY')).toBe('AUTHORITY_VERIFIED');
    expect(assertTransition('ASSIGN_WORKER', 'AUTHORITY_VERIFIED', 'AUTHORITY')).toBe('ASSIGNED_TO_FIELD');
    expect(assertTransition('START_WORK', 'ASSIGNED_TO_FIELD', 'WORKER')).toBe('IN_PROGRESS');
    expect(assertTransition('SUBMIT_VERIFICATION', 'IN_PROGRESS', 'WORKER')).toBe('VERIFICATION_UPLOADED');
    expect(assertTransition('APPROVE_RESOLUTION', 'VERIFICATION_UPLOADED', 'ADMIN')).toBe('RESOLVED');
    expect(assertTransition('CITIZEN_CONFIRM', 'RESOLVED', 'CITIZEN')).toBe('CLOSED');
  });
  it('returns 409 for invalid stage and 403 for disallowed role', () => {
    expect(statusOf(() => assertTransition('ASSIGN_WORKER', 'SUBMITTED', 'AUTHORITY'))).toBe(409);
    expect(statusOf(() => assertTransition('APPROVE_RESOLUTION', 'VERIFICATION_UPLOADED', 'WORKER'))).toBe(
      403,
    );
    expect(statusOf(() => assertTransition('TRIAGE_REVIEW', 'SUBMITTED', 'CITIZEN'))).toBe(403);
    expect(statusOf(() => assertTransition('CLOSE', 'CLOSED', 'AUTHORITY'))).toBe(409);
  });
  it('only the SYSTEM records AI analysis', () => {
    expect(canTransition('AI_ANALYSIS_RECORDED', 'SUBMITTED', 'SYSTEM')).toBe(true);
    expect(canTransition('AI_ANALYSIS_RECORDED', 'SUBMITTED', 'ADMIN')).toBe(false);
  });
  it('supports dispute/reopen and reassignment', () => {
    expect(assertTransition('CITIZEN_DISPUTE', 'RESOLVED', 'CITIZEN')).toBe('REOPENED');
    expect(assertTransition('ASSIGN_WORKER', 'REOPENED', 'AUTHORITY')).toBe('ASSIGNED_TO_FIELD');
  });
  it('workers can never approve resolutions or review triage', () => {
    for (const t of TRANSITIONS.filter(
      (x) => x.action === 'APPROVE_RESOLUTION' || x.action === 'TRIAGE_REVIEW',
    )) {
      expect(t.roles).not.toContain('WORKER');
    }
  });
  it('lists available actions per role', () => {
    expect(availableActions('RESOLVED', 'CITIZEN').sort()).toEqual(['CITIZEN_CONFIRM', 'CITIZEN_DISPUTE']);
    expect(availableActions('CLOSED', 'CITIZEN')).toEqual([]);
  });
});

describe('resource-level access policy', () => {
  const c: ComplaintScopeFacts = {
    reporterId: 'cit-1',
    municipalityId: 'm1',
    departmentId: 'roads',
    wardId: 'w1',
    workerIds: ['wrk-1'],
  };
  const s = (o: Partial<AccessSubject>): AccessSubject => ({
    userId: 'u',
    role: 'CITIZEN',
    jurisdictions: [],
    ...o,
  });

  it('citizens see only their own complaints', () => {
    expect(canViewComplaint(s({ userId: 'cit-1' }), c)).toBe(true);
    expect(canViewComplaint(s({ userId: 'cit-2' }), c)).toBe(false);
  });
  it('workers see only assigned complaints and cannot manage', () => {
    expect(canViewComplaint(s({ userId: 'wrk-1', role: 'WORKER' }), c)).toBe(true);
    expect(canViewComplaint(s({ userId: 'wrk-2', role: 'WORKER' }), c)).toBe(false);
    expect(canManageComplaint(s({ userId: 'wrk-1', role: 'WORKER' }), c)).toBe(false);
  });
  it('authorities are limited by municipality, department and ward', () => {
    const auth = (j: AccessSubject['jurisdictions']) => s({ role: 'AUTHORITY', jurisdictions: j });
    expect(canManageComplaint(auth([{ municipalityId: 'm1', departmentId: null, wardId: null }]), c)).toBe(
      true,
    );
    expect(canManageComplaint(auth([{ municipalityId: 'm1', departmentId: 'roads', wardId: null }]), c)).toBe(
      true,
    );
    expect(
      canManageComplaint(auth([{ municipalityId: 'm1', departmentId: 'sanitation', wardId: null }]), c),
    ).toBe(false);
    expect(canManageComplaint(auth([{ municipalityId: 'm1', departmentId: null, wardId: 'w2' }]), c)).toBe(
      false,
    );
    expect(canManageComplaint(auth([{ municipalityId: 'm2', departmentId: null, wardId: null }]), c)).toBe(
      false,
    );
    expect(canManageComplaint(auth([]), c)).toBe(false);
  });
  it('complaints outside any municipality are manageable only by admins', () => {
    const outside = { ...c, municipalityId: null };
    expect(
      canManageComplaint(
        s({ role: 'AUTHORITY', jurisdictions: [{ municipalityId: 'm1', departmentId: null, wardId: null }] }),
        outside,
      ),
    ).toBe(false);
    expect(canManageComplaint(s({ role: 'ADMIN' }), outside)).toBe(true);
  });

  it('scopes worker visibility and complaint eligibility by jurisdiction', () => {
    const roadsWorkerJ = [{ municipalityId: 'm1', departmentId: 'roads', wardId: 'w1' }];
    const sanWorkerJ = [{ municipalityId: 'm1', departmentId: 'sanitation', wardId: null }];
    const otherMuniWorkerJ = [{ municipalityId: 'm2', departmentId: null, wardId: null }];
    const roadsAuth = s({
      role: 'AUTHORITY',
      jurisdictions: [{ municipalityId: 'm1', departmentId: 'roads', wardId: null }],
    });
    const muniAuth = s({
      role: 'AUTHORITY',
      jurisdictions: [{ municipalityId: 'm1', departmentId: null, wardId: null }],
    });

    expect(workerVisibleToSubject(roadsAuth, roadsWorkerJ)).toBe(true);
    expect(workerVisibleToSubject(roadsAuth, sanWorkerJ)).toBe(false);
    expect(workerVisibleToSubject(muniAuth, sanWorkerJ)).toBe(true);
    expect(workerVisibleToSubject(muniAuth, otherMuniWorkerJ)).toBe(false);
    expect(workerVisibleToSubject(s({ role: 'CITIZEN' }), roadsWorkerJ)).toBe(false);
    expect(workerCoversComplaint(roadsWorkerJ, c)).toBe(true);
    expect(workerCoversComplaint(sanWorkerJ, c)).toBe(false);
  });
});
