import sharp from 'sharp';
import request from 'supertest';
import type { Express } from 'express';
import { prisma } from '../../src/db/prisma.js';
import { hashPassword } from '../../src/modules/auth/password.js';
import { DEFAULT_PRIORITY_POLICY } from '../../src/modules/priority/priority.policy.js';
import { DEFAULT_SLA_HOURS } from '../../src/modules/sla/sla.policy.js';

export const hasDb = Boolean(process.env.TEST_DATABASE_URL);
export const PASSWORD = 'Test-Passw0rd';
export const CENTER = { lat: 30.901, lng: 75.8573 };

const TABLES = [
  'Notification',
  'ResolutionReview',
  'ComplaintEvent',
  'DuplicateCandidate',
  'PriorityAssessment',
  'AiTriageResult',
  'ComplaintMedia',
  'WorkOrder',
  'Complaint',
  'TicketCounter',
  'IdempotencyKey',
  'RoutingRule',
  'StaffAssignment',
  'PriorityPolicy',
  'SlaPolicy',
  'Ward',
  'Department',
  'Municipality',
  'RefreshSession',
  'UserPreference',
  'User',
];

/** TRUNCATE is not blocked by the append-only row trigger (it only guards UPDATE/DELETE). */
export async function resetDb() {
  const dbUrl = process.env.DATABASE_URL ?? '';
  if (process.env.NODE_ENV !== 'test' || !/test/i.test(new URL(dbUrl).pathname)) {
    throw new Error('Refusing to truncate a non-test database');
  }
  await prisma.$executeRawUnsafe(`TRUNCATE ${TABLES.map((t) => `"${t}"`).join(', ')} CASCADE`);
}

export async function seedReference() {
  const muni = await prisma.municipality.create({
    data: {
      code: 'TEST-MUNI',
      name: 'Test Municipality',
      state: 'Punjab',
      centerLatitude: CENTER.lat,
      centerLongitude: CENTER.lng,
      serviceRadiusMetres: 20_000,
    },
  });
  const ward = await prisma.ward.create({
    data: {
      municipalityId: muni.id,
      code: 'W1',
      name: 'Model Town',
      centerLatitude: CENTER.lat,
      centerLongitude: CENTER.lng,
    },
  });
  const roads = await prisma.department.create({
    data: { municipalityId: muni.id, code: 'ROADS', name: 'Roads & Public Works' },
  });
  const sanitation = await prisma.department.create({
    data: { municipalityId: muni.id, code: 'SANITATION', name: 'Sanitation & Solid Waste' },
  });
  await prisma.routingRule.createMany({
    data: [
      { municipalityId: muni.id, category: 'POTHOLE', departmentId: roads.id },
      { municipalityId: muni.id, category: 'GARBAGE_ACCUMULATION', departmentId: sanitation.id },
    ],
  });
  await prisma.priorityPolicy.create({
    data: { version: 'test-v1', config: DEFAULT_PRIORITY_POLICY, isActive: true },
  });
  await prisma.slaPolicy.create({
    data: { version: 'test-sla', hoursByPriority: DEFAULT_SLA_HOURS, isActive: true },
  });
  const passwordHash = await hashPassword(PASSWORD);
  const staff = async (
    email: string,
    role: 'AUTHORITY' | 'WORKER' | 'ADMIN',
    badgeId: string,
    j?: { departmentId?: string | null },
  ) =>
    prisma.user.create({
      data: {
        name: email.split('@')[0]!,
        email,
        passwordHash,
        role,
        badgeId,
        preferences: { create: {} },
        ...(j
          ? {
              staffAssignments: { create: { municipalityId: muni.id, departmentId: j.departmentId ?? null } },
            }
          : {}),
      },
    });
  const authority = await staff('officer@test.example.com', 'AUTHORITY', 'MC-T1', { departmentId: null });
  const sanitationOfficer = await staff('sanitation@test.example.com', 'AUTHORITY', 'MC-T2', {
    departmentId: sanitation.id,
  });
  const roadsWorker = await staff('roads.crew@test.example.com', 'WORKER', 'CREW-T1', {
    departmentId: roads.id,
  });
  const sanitationWorker = await staff('san.crew@test.example.com', 'WORKER', 'CREW-T2', {
    departmentId: sanitation.id,
  });
  const admin = await staff('admin@test.example.com', 'ADMIN', 'ADM-T1');
  return {
    muni,
    ward,
    roads,
    sanitation,
    authority,
    sanitationOfficer,
    roadsWorker,
    sanitationWorker,
    admin,
  };
}

export async function login(app: Express, email: string, password = PASSWORD) {
  const res = await request(app).post('/api/v1/auth/login').send({ email, password });
  if (res.status !== 200)
    throw new Error(`login failed for ${email}: ${res.status} ${JSON.stringify(res.body)}`);
  return res.body.data.tokens.accessToken as string;
}

export const pngBuffer = () =>
  sharp({ create: { width: 32, height: 32, channels: 3, background: '#556677' } })
    .png()
    .toBuffer();
export const bearer = (t: string) => ({ Authorization: `Bearer ${t}` });
