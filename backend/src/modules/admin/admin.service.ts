import { randomInt } from 'node:crypto';
import { z } from 'zod';
import { prisma } from '../../db/prisma.js';
import type { Prisma } from '../../generated/prisma/client.js';
import { conflict, notFound, unprocessable } from '../../utils/errors.js';
import { hashPassword } from '../auth/password.js';
import { passwordSchema } from '../auth/auth.schemas.js';
import { toAuthUser, userWithProfile } from '../users/user.mapper.js';
import { PriorityPolicyConfigSchema } from '../priority/priority.policy.js';
import { SlaHoursSchema } from '../sla/sla.policy.js';
import { categoryInput } from '../complaints/complaint.schemas.js';

const code = z
  .string()
  .trim()
  .regex(/^[A-Z0-9_-]{2,40}$/, 'Uppercase code, 2–40 chars');

export const provisionUserSchema = z
  .object({
    name: z.string().trim().min(2).max(100),
    email: z.string().trim().toLowerCase().email(),
    password: passwordSchema,
    role: z.enum(['AUTHORITY', 'WORKER', 'ADMIN']),
    badgeId: z
      .string()
      .trim()
      .regex(/^[A-Z0-9-]{3,30}$/)
      .optional(),
    phone: z
      .string()
      .regex(/^[6-9]\d{9}$/)
      .optional(),
    jurisdictions: z
      .array(
        z
          .object({
            municipalityId: z.string().uuid(),
            departmentId: z.string().uuid().nullish(),
            wardId: z.string().uuid().nullish(),
          })
          .strict(),
      )
      .max(20)
      .default([]),
  })
  .strict();

export const userStatusSchema = z.object({ status: z.enum(['ACTIVE', 'SUSPENDED', 'DISABLED']) }).strict();
export const listUsersSchema = z
  .object({
    role: z.enum(['CITIZEN', 'AUTHORITY', 'WORKER', 'ADMIN']).optional(),
    page: z.coerce.number().int().min(1).default(1),
    pageSize: z.coerce.number().int().min(1).max(100).default(25),
  })
  .strict();

export const municipalitySchema = z
  .object({
    code,
    name: z.string().trim().min(2).max(150),
    state: z.string().trim().min(2).max(100),
    district: z.string().trim().max(100).optional(),
    centerLatitude: z.number().min(-90).max(90),
    centerLongitude: z.number().min(-180).max(180),
    serviceRadiusMetres: z.number().int().min(100).max(200_000),
  })
  .strict();

export const departmentSchema = z
  .object({ municipalityId: z.string().uuid(), code, name: z.string().trim().min(2).max(150) })
  .strict();
export const departmentUpdateSchema = z
  .object({ name: z.string().trim().min(2).max(150).optional(), isActive: z.boolean().optional() })
  .strict();
export const wardSchema = z
  .object({
    municipalityId: z.string().uuid(),
    code,
    name: z.string().trim().min(2).max(100),
    pincode: z
      .string()
      .regex(/^[1-9]\d{5}$/)
      .optional(),
    centerLatitude: z.number().min(-90).max(90).optional(),
    centerLongitude: z.number().min(-180).max(180).optional(),
  })
  .strict();
export const wardUpdateSchema = z
  .object({
    name: z.string().trim().min(2).max(100).optional(),
    pincode: z
      .string()
      .regex(/^[1-9]\d{5}$/)
      .optional(),
    centerLatitude: z.number().min(-90).max(90).optional(),
    centerLongitude: z.number().min(-180).max(180).optional(),
    isActive: z.boolean().optional(),
  })
  .strict();
export const routingRuleSchema = z
  .object({
    municipalityId: z.string().uuid(),
    category: categoryInput,
    departmentId: z.string().uuid(),
    wardId: z.string().uuid().nullish(),
    notes: z.string().max(500).optional(),
  })
  .strict();
export const priorityPolicySchema = z
  .object({
    version: z.string().trim().min(2).max(50),
    description: z.string().max(500).optional(),
    municipalityId: z.string().uuid().nullish(),
    config: PriorityPolicyConfigSchema,
    activate: z.boolean().default(false),
  })
  .strict();
export const slaPolicySchema = z
  .object({
    version: z.string().trim().min(2).max(50),
    description: z.string().max(500).optional(),
    municipalityId: z.string().uuid().nullish(),
    hoursByPriority: SlaHoursSchema,
    activate: z.boolean().default(false),
  })
  .strict();
export const staffAssignmentSchema = z
  .object({
    userId: z.string().uuid(),
    municipalityId: z.string().uuid(),
    departmentId: z.string().uuid().nullish(),
    wardId: z.string().uuid().nullish(),
  })
  .strict();

async function assertJurisdictionRefs(j: {
  municipalityId: string;
  departmentId?: string | null | undefined;
  wardId?: string | null | undefined;
}) {
  const m = await prisma.municipality.findUnique({ where: { id: j.municipalityId } });
  if (!m) throw unprocessable('Municipality not found');
  if (j.departmentId) {
    const d = await prisma.department.findUnique({ where: { id: j.departmentId } });
    if (!d || d.municipalityId !== j.municipalityId)
      throw unprocessable('Department does not belong to the municipality');
  }
  if (j.wardId) {
    const w = await prisma.ward.findUnique({ where: { id: j.wardId } });
    if (!w || w.municipalityId !== j.municipalityId)
      throw unprocessable('Ward does not belong to the municipality');
  }
}

export async function provisionUser(input: z.infer<typeof provisionUserSchema>) {
  if (await prisma.user.findUnique({ where: { email: input.email } })) throw conflict('Email already in use');
  for (const j of input.jurisdictions) await assertJurisdictionRefs(j);
  if (input.role !== 'ADMIN' && input.jurisdictions.length === 0)
    throw unprocessable('AUTHORITY and WORKER accounts need at least one jurisdiction');
  const prefix = input.role === 'AUTHORITY' ? 'MC-OFF' : input.role === 'WORKER' ? 'CREW' : 'ADM';
  const user = await prisma.user.create({
    data: {
      name: input.name,
      email: input.email,
      passwordHash: await hashPassword(input.password),
      role: input.role,
      badgeId: input.badgeId ?? `${prefix}-${randomInt(1000, 99999)}`,
      phone: input.phone,
      preferences: { create: {} },
      staffAssignments: {
        create: input.jurisdictions.map((j) => ({
          municipalityId: j.municipalityId,
          departmentId: j.departmentId ?? null,
          wardId: j.wardId ?? null,
        })),
      },
    },
    ...userWithProfile,
  });
  return toAuthUser(user);
}

export async function listUsers(q: z.infer<typeof listUsersSchema>) {
  const where: Prisma.UserWhereInput = q.role ? { role: q.role } : {};
  const [rows, total] = await Promise.all([
    prisma.user.findMany({
      where,
      ...userWithProfile,
      orderBy: { createdAt: 'desc' },
      skip: (q.page - 1) * q.pageSize,
      take: q.pageSize,
    }),
    prisma.user.count({ where }),
  ]);
  return { items: rows.map(toAuthUser), total };
}

export async function setUserStatus(
  adminId: string,
  userId: string,
  status: 'ACTIVE' | 'SUSPENDED' | 'DISABLED',
) {
  if (adminId === userId) throw unprocessable('You cannot change your own account status');
  const u = await prisma.user.findUnique({ where: { id: userId } });
  if (!u) throw notFound('User');
  await prisma.$transaction([
    prisma.user.update({ where: { id: userId }, data: { status } }),
    ...(status !== 'ACTIVE'
      ? [
          prisma.refreshSession.updateMany({
            where: { userId, revokedAt: null },
            data: { revokedAt: new Date(), revokeReason: `ACCOUNT_${status}` },
          }),
        ]
      : []),
  ]);
  const updated = await prisma.user.findUniqueOrThrow({ where: { id: userId }, ...userWithProfile });
  return toAuthUser(updated);
}

export async function addStaffAssignment(input: z.infer<typeof staffAssignmentSchema>) {
  const u = await prisma.user.findUnique({ where: { id: input.userId } });
  if (!u || (u.role !== 'AUTHORITY' && u.role !== 'WORKER'))
    throw unprocessable('Jurisdictions apply to AUTHORITY or WORKER users only');
  await assertJurisdictionRefs(input);
  return prisma.staffAssignment.create({
    data: {
      userId: input.userId,
      municipalityId: input.municipalityId,
      departmentId: input.departmentId ?? null,
      wardId: input.wardId ?? null,
    },
  });
}

export async function deactivateStaffAssignment(id: string) {
  const a = await prisma.staffAssignment.findUnique({ where: { id } });
  if (!a) throw notFound('Staff assignment');
  return prisma.staffAssignment.update({ where: { id }, data: { isActive: false } });
}

export const listMunicipalities = () => prisma.municipality.findMany({ orderBy: { name: 'asc' } });
export async function createMunicipality(d: z.infer<typeof municipalitySchema>) {
  return prisma.$transaction(async (tx) => {
    const municipality = await tx.municipality.create({ data: d });
    await tx.department.createMany({ data: [
      { municipalityId: municipality.id, code: 'ROADS_PUBLIC_WORKS', name: 'Roads & Public Works' },
      { municipalityId: municipality.id, code: 'SANITATION_SOLID_WASTE', name: 'Sanitation & Solid Waste' },
      { municipalityId: municipality.id, code: 'ELECTRICAL_STREET_LIGHTING', name: 'Electrical & Street Lighting' },
      { municipalityId: municipality.id, code: 'WATER_SUPPLY_PIPELINES', name: 'Water Supply & Pipelines' },
      { municipalityId: municipality.id, code: 'DRAINAGE_SEWERAGE', name: 'Drainage & Sewerage' },
    ] });
    return municipality;
  });
}
export const listDepartments = (municipalityId?: string) =>
  prisma.department.findMany({ where: municipalityId ? { municipalityId } : {}, orderBy: { name: 'asc' } });
export async function createDepartment(d: z.infer<typeof departmentSchema>) {
  await assertJurisdictionRefs({ municipalityId: d.municipalityId });
  return prisma.department.create({ data: d });
}
export const updateDepartment = (id: string, d: z.infer<typeof departmentUpdateSchema>) =>
  prisma.department.update({ where: { id }, data: d });
export const listWards = (municipalityId?: string) =>
  prisma.ward.findMany({ where: municipalityId ? { municipalityId } : {}, orderBy: { name: 'asc' } });
export async function createWard(d: z.infer<typeof wardSchema>) {
  await assertJurisdictionRefs({ municipalityId: d.municipalityId });
  return prisma.ward.create({ data: d });
}
export const updateWard = (id: string, d: z.infer<typeof wardUpdateSchema>) =>
  prisma.ward.update({ where: { id }, data: d });

export const listRoutingRules = () =>
  prisma.routingRule.findMany({ include: { department: true, ward: true }, orderBy: { category: 'asc' } });
export async function createRoutingRule(d: z.infer<typeof routingRuleSchema>) {
  await assertJurisdictionRefs({
    municipalityId: d.municipalityId,
    departmentId: d.departmentId,
    wardId: d.wardId,
  });
  return prisma.$transaction(async (tx) => {
    // One active rule per (municipality, category, ward): deactivate the previous one.
    await tx.routingRule.updateMany({
      where: {
        municipalityId: d.municipalityId,
        category: d.category,
        wardId: d.wardId ?? null,
        isActive: true,
      },
      data: { isActive: false },
    });
    return tx.routingRule.create({ data: { ...d, wardId: d.wardId ?? null } });
  });
}

export const listPriorityPolicies = () => prisma.priorityPolicy.findMany({ orderBy: { createdAt: 'desc' } });
export async function createPriorityPolicy(d: z.infer<typeof priorityPolicySchema>) {
  return prisma.$transaction(async (tx) => {
    if (d.activate)
      await tx.priorityPolicy.updateMany({
        where: { municipalityId: d.municipalityId ?? null, isActive: true },
        data: { isActive: false },
      });
    return tx.priorityPolicy.create({
      data: {
        version: d.version,
        description: d.description,
        municipalityId: d.municipalityId ?? null,
        config: d.config,
        isActive: d.activate,
      },
    });
  });
}
export async function activatePriorityPolicy(id: string) {
  return prisma.$transaction(async (tx) => {
    const p = await tx.priorityPolicy.findUnique({ where: { id } });
    if (!p) throw notFound('Priority policy');
    await tx.priorityPolicy.updateMany({
      where: { municipalityId: p.municipalityId, isActive: true },
      data: { isActive: false },
    });
    return tx.priorityPolicy.update({ where: { id }, data: { isActive: true } });
  });
}

export const listSlaPolicies = () => prisma.slaPolicy.findMany({ orderBy: { createdAt: 'desc' } });
export async function createSlaPolicy(d: z.infer<typeof slaPolicySchema>) {
  return prisma.$transaction(async (tx) => {
    if (d.activate)
      await tx.slaPolicy.updateMany({
        where: { municipalityId: d.municipalityId ?? null, isActive: true },
        data: { isActive: false },
      });
    return tx.slaPolicy.create({
      data: {
        version: d.version,
        description: d.description,
        municipalityId: d.municipalityId ?? null,
        hoursByPriority: d.hoursByPriority,
        isActive: d.activate,
      },
    });
  });
}
export async function activateSlaPolicy(id: string) {
  return prisma.$transaction(async (tx) => {
    const p = await tx.slaPolicy.findUnique({ where: { id } });
    if (!p) throw notFound('SLA policy');
    await tx.slaPolicy.updateMany({
      where: { municipalityId: p.municipalityId, isActive: true },
      data: { isActive: false },
    });
    return tx.slaPolicy.update({ where: { id }, data: { isActive: true } });
  });
}
