/**
 * Department routing (pure). Rules are configurable rows (RoutingRule). Resolution order:
 *   1. complaint outside every supported municipality  -> no department, review required
 *   2. UNKNOWN category                                -> no department, review required
 *   3. active ward-specific rule for (municipality, category, ward)
 *   4. active municipality-wide rule for (municipality, category)
 *   5. no matching rule                                -> no department, review required
 * The initial category→department mapping is a prototype default (see seed).
 */
import type { ComplaintCategory } from '../../generated/prisma/enums.js';

export interface RoutingRuleLike {
  id: string;
  category: ComplaintCategory;
  wardId: string | null;
  departmentId: string;
  departmentName: string;
  isActive: boolean;
}

export interface RoutingDecision {
  departmentId: string | null;
  departmentName: string | null;
  ruleId: string | null;
  matchedOn: 'WARD_RULE' | 'MUNICIPALITY_RULE' | 'NONE';
  rationale: string;
  reviewRequired: boolean;
  reviewReason: string | null;
}

export function recommendDepartment(args: {
  category: ComplaintCategory;
  municipalityId: string | null;
  wardId: string | null;
  rules: RoutingRuleLike[];
}): RoutingDecision {
  const none = (reason: string, rationale: string): RoutingDecision => ({
    departmentId: null,
    departmentName: null,
    ruleId: null,
    matchedOn: 'NONE',
    rationale,
    reviewRequired: true,
    reviewReason: reason,
  });
  if (!args.municipalityId) {
    return none(
      'OUTSIDE_SERVICE_AREA',
      'Location is outside every supported municipality; not routed automatically.',
    );
  }
  if (args.category === 'UNKNOWN') {
    return none('CATEGORY_UNKNOWN', 'Category is unknown; a department must be chosen by staff.');
  }
  const active = args.rules.filter((r) => r.isActive && r.category === args.category);
  const wardRule = args.wardId ? active.find((r) => r.wardId === args.wardId) : undefined;
  const muniRule = active.find((r) => r.wardId === null);
  const rule = wardRule ?? muniRule;
  if (!rule) return none('NO_ROUTING_RULE', `No active routing rule for category ${args.category}.`);
  return {
    departmentId: rule.departmentId,
    departmentName: rule.departmentName,
    ruleId: rule.id,
    matchedOn: wardRule ? 'WARD_RULE' : 'MUNICIPALITY_RULE',
    rationale: wardRule
      ? `Ward-specific rule routes ${args.category} to ${rule.departmentName}.`
      : `Municipality default rule routes ${args.category} to ${rule.departmentName}.`,
    reviewRequired: false,
    reviewReason: null,
  };
}
