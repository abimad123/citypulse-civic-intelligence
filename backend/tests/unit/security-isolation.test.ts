import type { Request, Response } from 'express';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  prisma: {
    complaint: { findUnique: vi.fn() },
    complaintMedia: { findUnique: vi.fn() },
    registrationOtp: { findFirst: vi.fn(), updateMany: vi.fn() },
    user: { findUnique: vi.fn(), create: vi.fn() },
    refreshSession: { create: vi.fn() },
  },
  storage: { getStream: vi.fn(), delete: vi.fn() },
}));

vi.mock('../../src/db/prisma.js', () => ({ prisma: mocks.prisma }));
vi.mock('../../src/integrations/storage/index.js', () => ({ storage: () => mocks.storage }));

import { complaintScopeWhere } from '../../src/modules/access/access.service.js';
import { getComplaintDetail } from '../../src/modules/complaints/complaint.service.js';
import { registerInitiateSchema, registerSchema } from '../../src/modules/auth/auth.schemas.js';
import { registerCitizen, verifyCitizenRegistration } from '../../src/modules/auth/auth.service.js';
import { signAccessToken } from '../../src/modules/auth/tokens.js';
import { mediaRouter } from '../../src/modules/media/media.routes.js';
import { signMediaUrl } from '../../src/modules/media/media.service.js';
import { toAuthUser } from '../../src/modules/users/user.mapper.js';
import { hashOtp, nextOtpFailure } from '../../src/modules/auth/password-reset-otp.js';

const citizenA = { userId: '11111111-1111-4111-8111-111111111111', role: 'CITIZEN' as const, name: 'Citizen A', email: 'a@example.com' };
const complaintB = {
  reporterId: '22222222-2222-4222-8222-222222222222',
  municipalityId: null,
  departmentId: null,
  wardId: null,
  workOrders: [],
};

beforeEach(() => {
  vi.clearAllMocks();
});

describe('security isolation', () => {
  it('always scopes a citizen complaint list to that citizen ID', () => {
    expect(complaintScopeWhere({ userId: citizenA.userId, role: citizenA.role, jurisdictions: [] })).toEqual({
      reporterId: citizenA.userId,
    });
  });

  it('returns 404 when Citizen A requests Citizen B complaint details', async () => {
    mocks.prisma.complaint.findUnique.mockResolvedValue(complaintB);
    await expect(getComplaintDetail(citizenA, '33333333-3333-4333-8333-333333333333')).rejects.toMatchObject({ status: 404 });
  });

  it('denies Citizen A access to Citizen B media, even with B’s valid signed URL', async () => {
    const mediaId = 'f0f0f0f0-1111-4111-8111-f0f0f0f0f0f0';
    mocks.prisma.complaintMedia.findUnique.mockResolvedValue({
      id: mediaId,
      complaintId: '33333333-3333-4333-8333-333333333333',
      storageKey: 'complaints/cb/report-photo-1.jpg',
      mimeType: 'image/jpeg',
      sizeBytes: 100,
    });
    mocks.prisma.user.findUnique.mockResolvedValue({ ...citizenA, id: citizenA.userId, status: 'ACTIVE' });
    mocks.prisma.complaint.findUnique.mockResolvedValue(complaintB);
    const signed = new URL(signMediaUrl(mediaId), 'http://localhost');
    const layer = mediaRouter.stack.find((entry) => entry.route?.path === '/:id/content');
    const handler = layer?.route?.stack[0]?.handle as unknown as (
      req: Request,
      res: Response,
      next: () => void,
    ) => Promise<void>;
    const makeRequest = (authorization?: string) => ({
      params: { id: mediaId },
      query: Object.fromEntries(signed.searchParams.entries()),
      headers: authorization ? { authorization } : {},
    }) as unknown as Request;

    await expect(handler(
      makeRequest(`Bearer ${signAccessToken(citizenA.userId, 'CITIZEN').token}`),
      {} as Response,
      vi.fn(),
    )).rejects.toMatchObject({ status: 404 });
    expect(mocks.storage.getStream).not.toHaveBeenCalled();

    await expect(handler(makeRequest(), {} as Response, vi.fn())).rejects.toMatchObject({ status: 401 });
  });

  it('rejects role mass assignment and persists public registration as CITIZEN', async () => {
    const payload = { name: 'Asha Verma', email: 'asha@example.com', password: 'Password1', role: 'ADMIN' };
    expect(registerSchema.safeParse(payload).success).toBe(false);
    expect(registerInitiateSchema.safeParse({
      fullName: 'Asha Verma', email: 'asha@example.com', password: 'Password1',
      phone: '9876543210', pincode: '141002', dpdpConsent: true, role: 'ADMIN',
    }).success).toBe(false);
    mocks.prisma.user.findUnique.mockResolvedValue(null);
    mocks.prisma.user.create.mockImplementation(async (args: { data: Record<string, unknown> }) => ({
      id: '44444444-4444-4444-8444-444444444444',
      name: String(args.data.name),
      email: String(args.data.email),
      role: args.data.role,
      status: 'ACTIVE',
      badgeId: String(args.data.badgeId),
      passwordHash: String(args.data.passwordHash),
      phone: null,
      pincode: null,
      signupLatitude: null,
      signupLongitude: null,
      dpdpConsentAt: null,
      isDemoData: false,
      lastLoginAt: null,
      createdAt: new Date(),
      updatedAt: new Date(),
      preferences: null,
      staffAssignments: [],
    }));
    mocks.prisma.refreshSession.create.mockResolvedValue({ id: 'session-new' });

    await registerCitizen({ name: 'Asha Verma', email: 'asha@example.com', password: 'Password1' }, {});

    expect(mocks.prisma.user.create).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({ role: 'CITIZEN' }),
    }));
  });

  it('marks the registration OTP used as soon as the fifth wrong guess is recorded', async () => {
    mocks.prisma.registrationOtp.findFirst.mockResolvedValue({
      id: '55555555-5555-4555-8555-555555555555',
      email: 'asha@example.com',
      payloadJson: {},
      codeHash: hashOtp('123456'),
      expiresAt: new Date(Date.now() + 60_000),
      attempts: 4,
      usedAt: null,
      createdAt: new Date(),
    });
    mocks.prisma.registrationOtp.updateMany.mockResolvedValue({ count: 1 });

    await expect(verifyCitizenRegistration('asha@example.com', '654321', {})).rejects.toMatchObject({
      status: 429,
      code: 'OTP_MAX_ATTEMPTS',
    });
    expect(mocks.prisma.registrationOtp.updateMany).toHaveBeenCalledWith(expect.objectContaining({
      where: expect.objectContaining({ attempts: 4 }),
      data: expect.objectContaining({ attempts: { increment: 1 }, usedAt: expect.any(Date) }),
    }));
  });

  it('computes the fifth failed attempt as exhausted', () => {
    let attempts = 0;
    for (let guess = 1; guess <= 5; guess++) {
      const failure = nextOtpFailure(attempts);
      attempts = failure.attempts;
      expect(failure.attempts).toBe(guess);
      expect(failure.exhausted).toBe(guess === 5);
    }
    expect(nextOtpFailure(attempts).exhausted).toBe(true);
  });

  it('never returns credential hashes or registration location in user DTOs', () => {
    const dto = toAuthUser({
      id: citizenA.userId,
      name: citizenA.name,
      email: citizenA.email,
      passwordHash: 'password-hash',
      role: 'CITIZEN',
      status: 'ACTIVE',
      badgeId: 'CIT-10001',
      phone: '+919876543210',
      pincode: '141002',
      signupLatitude: 30.9,
      signupLongitude: 75.8,
      dpdpConsentAt: new Date(),
      isDemoData: false,
      lastLoginAt: null,
      createdAt: new Date(),
      updatedAt: new Date(),
      preferences: null,
      staffAssignments: [],
    } as never);

    expect(dto).not.toHaveProperty('passwordHash');
    expect(dto).not.toHaveProperty('codeHash');
    expect(dto).not.toHaveProperty('signupLatitude');
    expect(dto).not.toHaveProperty('signupLongitude');
    expect(dto).not.toHaveProperty('dpdpConsentAt');
  });
});
