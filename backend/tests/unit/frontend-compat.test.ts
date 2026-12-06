import { describe, expect, it } from 'vitest';
import { buildCspDirectives } from '../../src/app.js';
import { dispatchCrewSchema, hitlTriageSchema } from '../../src/modules/complaints/complaint.schemas.js';
import { toComplaintSummary } from '../../src/modules/complaints/complaint.mapper.js';
import { preferencesSchema } from '../../src/modules/users/user.service.js';
import { toAuthUser } from '../../src/modules/users/user.mapper.js';
import { buildOpenApiSpec } from '../../src/openapi/spec.js';

describe('frontend HITL & dispatch compatibility schemas', () => {
  const id = '11111111-1111-4111-8111-111111111111';

  it('accepts frontend HitlDecisionPayload for confirm', () => {
    const parsed = hitlTriageSchema.safeParse({
      complaintId: id,
      decision: 'confirm',
      category: 'Pothole',
      department: 'Roads & Public Works',
      priority: 'P2 High',
      reasonCode: 'AI_TRIAGE_CONFIRMED',
      notes: '',
      officerName: 'Spoofed Officer',
      officerBadgeId: 'FAKE-99',
    });
    expect(parsed.success).toBe(true);
    if (parsed.success) {
      expect(parsed.data.category).toBe('POTHOLE');
      expect(parsed.data.priority).toBe('P2_HIGH');
    }
  });

  it('accepts frontend HitlDecisionPayload for override with reasonCode + notes', () => {
    const parsed = hitlTriageSchema.safeParse({
      complaintId: id,
      decision: 'override',
      category: 'Water Leakage',
      department: 'Water Supply & Pipelines',
      priority: 'P1 Critical',
      reasonCode: 'SEVERITY_ESCALATED_SAFETY',
      notes: 'Flooding near school gate',
      officerName: 'Harpreet Singh',
      officerBadgeId: 'MC-OFF-08',
    });
    expect(parsed.success).toBe(true);
    if (parsed.success) {
      expect(parsed.data.category).toBe('WATER_LEAKAGE');
      expect(parsed.data.priority).toBe('P1_CRITICAL');
    }
  });

  it('rejects override without a valid reason or without any target change', () => {
    expect(
      hitlTriageSchema.safeParse({
        decision: 'override',
        priority: 'P1 Critical',
        reasonCode: 'AI_TRIAGE_CONFIRMED',
        notes: '',
      }).success,
    ).toBe(false);
    expect(
      hitlTriageSchema.safeParse({
        decision: 'override',
        reasonCode: 'SEVERITY_ESCALATED_SAFETY',
        notes: 'Valid note here',
      }).success,
    ).toBe(false);
  });

  it('rejects unknown fields on hitlTriageSchema and dispatchCrewSchema (.strict())', () => {
    expect(
      hitlTriageSchema.safeParse({
        decision: 'confirm',
        stage: 'RESOLVED',
      }).success,
    ).toBe(false);
    expect(
      dispatchCrewSchema.safeParse({
        crewId: 'CREW-RD-04',
        status: 'IN_PROGRESS',
      }).success,
    ).toBe(false);
  });

  it('accepts frontend DispatchCrewPayload with badgeId or UUID', () => {
    expect(
      dispatchCrewSchema.safeParse({
        complaintId: id,
        crewId: 'CREW-RD-04',
        officerName: 'Harpreet Singh',
        officerBadgeId: 'MC-OFF-08',
      }).success,
    ).toBe(true);
    expect(dispatchCrewSchema.safeParse({ workerId: id }).success).toBe(true);
    expect(dispatchCrewSchema.safeParse({}).success).toBe(false);
  });
});

describe('complaint summary DTO compatibility', () => {
  it('includes imageUrls array and preserves null confidences when AI did not run', () => {
    const now = new Date('2026-12-01T10:00:00Z');
    const dto = toComplaintSummary(
      {
        id: '11111111-1111-4111-8111-111111111111',
        ticketNumber: 'TKT-2026-000001',
        reporterId: '22222222-2222-4222-8222-222222222222',
        citizenReportCount: 1,
        title: 'Deep pothole',
        description: 'Deep pothole on Model Town road',
        reportedCategory: 'POTHOLE',
        category: 'POTHOLE',
        priority: 'P1_CRITICAL',
        stage: 'SUBMITTED',
        departmentId: '33333333-3333-4333-8333-333333333333',
        recommendedDepartmentId: '33333333-3333-4333-8333-333333333333',
        routingRationale: null,
        triageReviewState: 'PENDING_REVIEW',
        triageReviewedById: null,
        triageReviewedAt: null,
        needsReview: true,
        reviewReasons: ['AI_DISABLED_MANUAL_REVIEW'],
        municipalityId: null,
        wardId: null,
        wardName: 'Model Town',
        state: 'Punjab',
        district: 'Ludhiana',
        city: 'Ludhiana',
        pincode: '141002',
        landmark: null,
        latitude: 30.9025,
        longitude: 75.8589,
        issueDuration: 'TODAY',
        nearSchoolOrHospital: false,
        trafficBlocked: true,
        openHazard: false,
        contactPhone: null,
        allowCallVerification: false,
        slaPolicyId: null,
        slaDueAt: new Date('2026-12-01T22:00:00Z'),
        submittedAt: now,
        resolvedAt: null,
        closedAt: null,
        isDemoData: false,
        createdAt: now,
        updatedAt: now,
        department: {
          id: '33333333-3333-4333-8333-333333333333',
          code: 'ROADS',
          name: 'Roads & Public Works',
        },
        ward: { id: '44444444-4444-4444-8444-444444444444', name: 'Model Town' },
        media: [
          {
            id: '55555555-5555-4555-8555-555555555555',
            complaintId: '11111111-1111-4111-8111-111111111111',
            uploadedById: '22222222-2222-4222-8222-222222222222',
            kind: 'REPORT_PHOTO',
            storageProvider: 'local',
            storageKey: 'k1',
            mimeType: 'image/jpeg',
            sizeBytes: 100,
            checksumSha256: 'a'.repeat(64),
            originalName: 'p1.jpg',
            metadataStripped: true,
            workOrderId: null,
            createdAt: now,
          },
          {
            id: '66666666-6666-4666-8666-666666666666',
            complaintId: '11111111-1111-4111-8111-111111111111',
            uploadedById: '22222222-2222-4222-8222-222222222222',
            kind: 'REPORT_PHOTO',
            storageProvider: 'local',
            storageKey: 'k2',
            mimeType: 'image/jpeg',
            sizeBytes: 100,
            checksumSha256: 'b'.repeat(64),
            originalName: 'p2.jpg',
            metadataStripped: true,
            workOrderId: null,
            createdAt: now,
          },
        ],
        triageResults: [],
        _count: { duplicateCandidates: 1, duplicateOf: 2 },
      },
      { userId: '22222222-2222-4222-8222-222222222222', role: 'CITIZEN', isStaff: false },
    );
    expect(dto.category).toBe('Pothole');
    expect(dto.department).toBe('Roads & Public Works');
    expect(dto.priority).toBe('P1 Critical');
    expect(dto.stage).toBe('Submitted');
    expect(dto.imageUrl).toContain('/media/55555555-5555-4555-8555-555555555555/content');
    expect(dto.imageUrls).toHaveLength(2);
    expect(dto.duplicateCount).toBe(3);
    expect([dto.visionConfidence, dto.nlpConfidence, dto.fusionScore]).toEqual([null, null, null]);
  });

  it('supports all 7 frontend preferredLanguage values in preferencesSchema and toAuthUser', () => {
    const langs = [
      ['English', 'ENGLISH'],
      ['Hindi', 'HINDI'],
      ['Punjabi', 'PUNJABI'],
      ['Malayalam', 'MALAYALAM'],
      ['Tamil', 'TAMIL'],
      ['Marathi', 'MARATHI'],
      ['Hinglish', 'HINGLISH'],
    ] as const;
    const now = new Date('2026-12-01T10:00:00Z');
    for (const [label, code] of langs) {
      const parsed = preferencesSchema.parse({ preferredLanguage: label });
      expect(parsed.preferredLanguage).toBe(code);
      const user = toAuthUser({
        id: '11111111-1111-4111-8111-111111111111',
        name: 'Asha',
        email: 'asha@example.com',
        passwordHash: 'hash',
        role: 'CITIZEN',
        status: 'ACTIVE',
        badgeId: 'CIT-10001',
        phone: null,
        pincode: null,
        signupLatitude: null,
        signupLongitude: null,
        dpdpConsentAt: null,
        isDemoData: false,
        lastLoginAt: null,
        createdAt: now,
        updatedAt: now,
        staffAssignments: [],
        preferences: {
          userId: '11111111-1111-4111-8111-111111111111',
          allowCallVerification: true,
          preferredLanguage: code,
          state: null,
          district: null,
          city: null,
          ward: null,
          pincode: null,
          landmark: null,
          autoStripMetadata: true,
          smsWhatsappAlerts: true,
          inAppNotifications: true,
          anonymousLeaderboard: false,
          updatedAt: now,
        },
      });
      expect(user.preferences?.preferredLanguage).toBe(label);
    }
    expect(preferencesSchema.safeParse({ preferredLanguage: 'Klingon' }).success).toBe(false);
  });

  it('exposes PATCH /triage, POST /dispatch, and GET /authority/workers in OpenAPI spec', () => {
    const spec = buildOpenApiSpec('/api/v1') as { paths: Record<string, Record<string, unknown>> };
    expect(spec.paths['/complaints/{id}/triage']?.patch).toBeDefined();
    expect(spec.paths['/complaints/{id}/dispatch']?.post).toBeDefined();
    expect(spec.paths['/authority/workers']?.get).toBeDefined();
  });

  it('builds CSP directives keeping strict defaults while omitting upgrade-insecure-requests on plain HTTP', () => {
    const httpCsp = buildCspDirectives(false);
    expect(httpCsp['upgrade-insecure-requests']).toBeUndefined();
    expect(httpCsp['script-src']).toEqual(["'self'"]);
    expect(httpCsp['object-src']).toEqual(["'none'"]);

    const httpsCsp = buildCspDirectives(true);
    expect(httpsCsp['upgrade-insecure-requests']).toEqual([]);
  });
});
