/**
 * DEVELOPMENT SEED — fictional demonstration data only (not official municipal records).
 *
 *  - Refuses to run when NODE_ENV=production.
 *  - Demo account password comes from SEED_DEMO_PASSWORD (never hard-coded).
 *  - Idempotent: reference data is upserted; demo complaints are created only once.
 *  - Demo complaints are created through the real services, so every triage result,
 *    priority assessment, routing decision and audit event is genuinely computed.
 *  - Names/badge ids mirror the frontend's DEMO_ACCOUNTS; emails use the reserved
 *    example.com domain so they can never belong to a real person.
 */
import 'dotenv/config';
import sharp from 'sharp';
import { prisma } from '../src/db/prisma.js';
import { hashPassword } from '../src/modules/auth/password.js';
import { passwordSchema } from '../src/modules/auth/auth.schemas.js';
import {
  DEFAULT_PRIORITY_POLICY,
  DEFAULT_PRIORITY_POLICY_VERSION,
} from '../src/modules/priority/priority.policy.js';
import { DEFAULT_SLA_HOURS, DEFAULT_SLA_VERSION } from '../src/modules/sla/sla.policy.js';
import { createComplaint } from '../src/modules/complaints/complaint.service.js';
import { createComplaintSchema } from '../src/modules/complaints/complaint.schemas.js';
import * as wf from '../src/modules/workflow/workflow.service.js';
import * as wo from '../src/modules/work-orders/work-order.service.js';
import type { AuthPrincipal } from '../src/types/auth.js';
import type { ComplaintCategory, UserRole } from '../src/generated/prisma/enums.js';

if (process.env.NODE_ENV === 'production') {
  console.error('Refusing to seed demo data with NODE_ENV=production.');
  process.exit(1);
}
const password = process.env.SEED_DEMO_PASSWORD;
if (!password || !passwordSchema.safeParse(password).success) {
  console.error('Set SEED_DEMO_PASSWORD (>= 8 chars, with a letter and a digit) in .env before seeding.');
  process.exit(1);
}

const WARDS = [
  { code: 'MODEL-TOWN', name: 'Model Town', lat: 30.9025, lng: 75.8589, pincode: '141002' },
  { code: 'SARABHA-NAGAR', name: 'Sarabha Nagar', lat: 30.9015, lng: 75.858, pincode: '141001' },
  { code: 'DUGRI', name: 'Dugri', lat: 30.9002, lng: 75.857, pincode: '141013' },
  { code: 'GILL-ROAD', name: 'Gill Road', lat: 30.9012, lng: 75.8568, pincode: '141006' },
  { code: 'FOCAL-POINT', name: 'Focal Point', lat: 30.9025, lng: 75.8585, pincode: '141010' },
  { code: 'CIVIL-LINES', name: 'Civil Lines', lat: 30.9008, lng: 75.8579, pincode: '141001' },
];

const DEPARTMENTS: { code: string; name: string; category: ComplaintCategory }[] = [
  { code: 'ROADS', name: 'Roads & Public Works', category: 'POTHOLE' },
  { code: 'SANITATION', name: 'Sanitation & Solid Waste', category: 'GARBAGE_ACCUMULATION' },
  { code: 'ELECTRICAL', name: 'Electrical & Street Lighting', category: 'DAMAGED_STREETLIGHT' },
  { code: 'WATER_SUPPLY', name: 'Water Supply & Pipelines', category: 'WATER_LEAKAGE' },
  { code: 'DRAINAGE', name: 'Drainage & Sewerage', category: 'DRAINAGE_PROBLEM' },
];

async function main() {
  const passwordHash = await hashPassword(password!);

  const muni = await prisma.municipality.upsert({
    where: { code: 'LDH-DEMO' },
    update: {},
    create: {
      code: 'LDH-DEMO',
      name: 'Ludhiana Municipal Corporation (demo)',
      state: 'Punjab',
      district: 'Ludhiana',
      centerLatitude: 30.901,
      centerLongitude: 75.8573,
      serviceRadiusMetres: 25_000,
      isDemoData: true,
    },
  });

  const wards: Record<string, string> = {};
  for (const w of WARDS) {
    const row = await prisma.ward.upsert({
      where: { municipalityId_code: { municipalityId: muni.id, code: w.code } },
      update: {},
      create: {
        municipalityId: muni.id,
        code: w.code,
        name: w.name,
        pincode: w.pincode,
        centerLatitude: w.lat,
        centerLongitude: w.lng,
      },
    });
    wards[w.name] = row.id;
  }

  const depts: Record<string, string> = {};
  for (const d of DEPARTMENTS) {
    const row = await prisma.department.upsert({
      where: { municipalityId_code: { municipalityId: muni.id, code: d.code } },
      update: {},
      create: { municipalityId: muni.id, code: d.code, name: d.name },
    });
    depts[d.code] = row.id;
    const existing = await prisma.routingRule.findFirst({
      where: { municipalityId: muni.id, category: d.category, wardId: null, isActive: true },
    });
    if (!existing) {
      await prisma.routingRule.create({
        data: {
          municipalityId: muni.id,
          category: d.category,
          departmentId: row.id,
          notes: 'Prototype default mapping (configurable)',
        },
      });
    }
  }

  await prisma.priorityPolicy.upsert({
    where: { version: DEFAULT_PRIORITY_POLICY_VERSION },
    update: {},
    create: {
      version: DEFAULT_PRIORITY_POLICY_VERSION,
      description: 'Unvalidated development defaults — see docs/priority-engine.md',
      config: DEFAULT_PRIORITY_POLICY,
      isActive: true,
    },
  });
  await prisma.slaPolicy.upsert({
    where: { version: DEFAULT_SLA_VERSION },
    update: {},
    create: {
      version: DEFAULT_SLA_VERSION,
      description: 'Demonstration SLA hours, not official guarantees',
      hoursByPriority: DEFAULT_SLA_HOURS,
      isActive: true,
    },
  });

  type SeedUser = {
    key: string;
    name: string;
    email: string;
    role: UserRole;
    badgeId: string;
    phone?: string;
    jurisdictions?: { dept?: string; ward?: string }[];
    ward?: string;
  };
  const USERS: SeedUser[] = [
    {
      key: 'citizen',
      name: 'Arjun Sharma',
      email: 'arjun.sharma@example.com',
      role: 'CITIZEN',
      badgeId: 'CIT-1042',
      phone: '9876543210',
      ward: 'Model Town',
    },
    {
      key: 'citizen2',
      name: 'Meera Kaur',
      email: 'meera.kaur@example.com',
      role: 'CITIZEN',
      badgeId: 'CIT-2087',
      ward: 'Sarabha Nagar',
    },
    {
      key: 'authority',
      name: 'Harpreet Singh',
      email: 'commissioner@citypulse-demo.example.com',
      role: 'AUTHORITY',
      badgeId: 'MC-OFF-08',
      jurisdictions: [{}],
    },
    {
      key: 'authority2',
      name: 'Simran Gill',
      email: 'sanitation.officer@citypulse-demo.example.com',
      role: 'AUTHORITY',
      badgeId: 'MC-OFF-12',
      jurisdictions: [{ dept: 'SANITATION' }],
    },
    {
      key: 'worker',
      name: 'Rajesh Kumar',
      email: 'rajesh.crew4@citypulse-demo.example.com',
      role: 'WORKER',
      badgeId: 'CREW-RD-04',
      jurisdictions: [
        { dept: 'ROADS', ward: 'Model Town' },
        { dept: 'ROADS', ward: 'Sarabha Nagar' },
      ],
    },
    {
      key: 'worker2',
      name: 'Gurpreet Sandhu',
      email: 'gurpreet.crew2@citypulse-demo.example.com',
      role: 'WORKER',
      badgeId: 'CREW-SN-02',
      jurisdictions: [{ dept: 'SANITATION' }],
    },
    {
      key: 'admin',
      name: 'CityPulse Admin',
      email: 'admin@citypulse-demo.example.com',
      role: 'ADMIN',
      badgeId: 'ADM-01',
    },
  ];
  const users: Record<string, AuthPrincipal> = {};
  for (const u of USERS) {
    const row = await prisma.user.upsert({
      where: { email: u.email },
      update: { passwordHash, status: 'ACTIVE', emailVerified: true },
      create: {
        name: u.name,
        email: u.email,
        passwordHash,
        emailVerified: true,
        role: u.role,
        badgeId: u.badgeId,
        phone: u.phone,
        isDemoData: true,
        preferences: { create: { ward: u.ward, city: 'Ludhiana', district: 'Ludhiana', state: 'Punjab' } },
      },
    });
    if (u.jurisdictions && (await prisma.staffAssignment.count({ where: { userId: row.id } })) === 0) {
      await prisma.staffAssignment.createMany({
        data: u.jurisdictions.map((j) => ({
          userId: row.id,
          municipalityId: muni.id,
          departmentId: j.dept ? depts[j.dept]! : null,
          wardId: j.ward ? wards[j.ward]! : null,
        })),
      });
    }
    users[u.key] = { userId: row.id, role: row.role, name: row.name, email: row.email };
  }

  if ((await prisma.complaint.count({ where: { isDemoData: true } })) > 0) {
    console.log('Demo complaints already present — skipping complaint creation.');
    return;
  }

  const submit = async (who: AuthPrincipal, body: Record<string, unknown>) => {
    const c = await createComplaint(who, createComplaintSchema.parse(body), undefined);
    await prisma.complaint.update({ where: { id: c.id }, data: { isDemoData: true } });
    return c;
  };
  const ward = (name: string) => WARDS.find((w) => w.name === name)!;

  const pothole = await submit(users.citizen!, {
    description: 'Deep pothole near the Gill Road market crossing; two-wheelers are swerving into traffic.',
    reportedCategory: 'POTHOLE',
    lat: ward('Model Town').lat + 0.0004,
    lng: ward('Model Town').lng,
    ward: 'Model Town',
    city: 'Ludhiana',
    district: 'Ludhiana',
    state: 'Punjab',
    pincode: '141002',
    landmark: 'Near Gol Market Chowk',
    trafficBlocked: true,
    issueDuration: 'TWO_TO_FIVE_DAYS',
  });
  const garbage = await submit(users.citizen2!, {
    description: 'Garbage pile blocking the pedestrian path next to the park gate for a week.',
    reportedCategory: 'GARBAGE_ACCUMULATION',
    lat: ward('Sarabha Nagar').lat,
    lng: ward('Sarabha Nagar').lng + 0.0003,
    ward: 'Sarabha Nagar',
    city: 'Ludhiana',
    state: 'Punjab',
    pincode: '141001',
    issueDuration: 'OVER_A_WEEK',
  });
  const light = await submit(users.citizen!, {
    description: 'Streetlight pole is dark at the Model Town junction; the road is unsafe at night.',
    reportedCategory: 'DAMAGED_STREETLIGHT',
    lat: ward('Model Town').lat - 0.0006,
    lng: ward('Model Town').lng + 0.0004,
    ward: 'Model Town',
    city: 'Ludhiana',
    state: 'Punjab',
    nearSchoolOrHospital: true,
  });
  await submit(users.citizen2!, {
    description: 'Water pipeline leak flooding the lane in front of the block; water is being wasted.',
    reportedCategory: 'WATER_LEAKAGE',
    lat: ward('Civil Lines').lat,
    lng: ward('Civil Lines').lng,
    ward: 'Civil Lines',
    city: 'Ludhiana',
    state: 'Punjab',
    openHazard: true,
  });
  await submit(users.citizen!, {
    description: 'Drain overflowing near the Dugri market after light rain, sewage on the road.',
    reportedCategory: 'DRAINAGE_PROBLEM',
    lat: ward('Dugri').lat,
    lng: ward('Dugri').lng,
    ward: 'Dugri',
    city: 'Ludhiana',
    state: 'Punjab',
  });

  // Walk demo complaints through the real workflow.
  const authority = users.authority!;
  await wf.overrideTriage(authority, light.id, {
    priority: 'P1_CRITICAL',
    reason: 'Dark junction outside a school; raised on review',
  });
  await wf.confirmTriage(authority, garbage.id, 'Verified from citizen description');
  await wf.confirmTriage(authority, pothole.id, 'Verified; traffic impact confirmed');
  const assigned = await wf.assignWorker(authority, pothole.id, {
    workerId: users.worker!.userId,
    instructions: 'Fill and compact; cone off the area.',
  });
  const order = assigned.workOrders[0]!;
  await wo.acceptWorkOrder(users.worker!, order.id);
  await wo.startWorkOrder(users.worker!, order.id);
  const png = await sharp({
    create: { width: 64, height: 64, channels: 3, background: { r: 90, g: 90, b: 90 } },
  })
    .png()
    .toBuffer();
  const file = { buffer: png, originalname: 'demo-after.png', size: png.length } as Express.Multer.File;
  await wo.submitVerification(
    users.worker!,
    order.id,
    { notes: 'Pothole filled and compacted (demo evidence image).' },
    { evidence: [file] },
  );
  await wf.reviewVerification(authority, pothole.id, 'APPROVE', 'Repair verified from evidence');
  await wf.citizenReview(users.citizen!, pothole.id, 'CONFIRM', 'Looks fixed, thank you');

  console.log(
    `Seeded municipality ${muni.code}, ${WARDS.length} wards, ${DEPARTMENTS.length} departments, ${USERS.length} users, 5 demo complaints.`,
  );
}

main()
  .catch((err: unknown) => {
    console.error(err);
    process.exitCode = 1;
  })
  .finally(() => void prisma.$disconnect());
