import type { Db, Tx } from '../../db/prisma.js';
import {
  DEFAULT_PRIORITY_POLICY,
  DEFAULT_PRIORITY_POLICY_VERSION,
  PriorityPolicyConfigSchema,
  type PriorityPolicyConfig,
} from '../priority/priority.policy.js';
import { DEFAULT_SLA_HOURS, DEFAULT_SLA_VERSION, SlaHoursSchema, type SlaHours } from '../sla/sla.policy.js';

export interface ActivePriorityPolicy {
  id: string | null;
  version: string;
  config: PriorityPolicyConfig;
}
export interface ActiveSlaPolicy {
  id: string | null;
  version: string;
  hours: SlaHours;
}

/**
 * Municipality-specific active policy, else the global active policy, else the built-in
 * default (flagged by id=null so it is visible in assessments).
 */
export async function activePriorityPolicy(
  tx: Tx | Db,
  municipalityId: string | null,
): Promise<ActivePriorityPolicy> {
  const rows = await tx.priorityPolicy.findMany({
    where: { isActive: true, OR: [{ municipalityId }, { municipalityId: null }] },
    orderBy: { createdAt: 'desc' },
  });
  const row =
    rows.find((r) => r.municipalityId === municipalityId) ?? rows.find((r) => r.municipalityId === null);
  if (row) {
    const parsed = PriorityPolicyConfigSchema.safeParse(row.config);
    if (parsed.success) return { id: row.id, version: row.version, config: parsed.data };
  }
  return {
    id: null,
    version: `${DEFAULT_PRIORITY_POLICY_VERSION} (built-in)`,
    config: DEFAULT_PRIORITY_POLICY,
  };
}

export async function activeSlaPolicy(tx: Tx | Db, municipalityId: string | null): Promise<ActiveSlaPolicy> {
  const rows = await tx.slaPolicy.findMany({
    where: { isActive: true, OR: [{ municipalityId }, { municipalityId: null }] },
    orderBy: { createdAt: 'desc' },
  });
  const row =
    rows.find((r) => r.municipalityId === municipalityId) ?? rows.find((r) => r.municipalityId === null);
  if (row) {
    const parsed = SlaHoursSchema.safeParse(row.hoursByPriority);
    if (parsed.success) return { id: row.id, version: row.version, hours: parsed.data };
  }
  return { id: null, version: `${DEFAULT_SLA_VERSION} (built-in)`, hours: DEFAULT_SLA_HOURS };
}
