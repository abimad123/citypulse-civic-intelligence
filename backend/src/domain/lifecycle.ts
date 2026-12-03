/**
 * Server-controlled complaint lifecycle state machine.
 *
 * Stages follow the frontend's 8-stage TicketStage enum, plus two backend paths:
 *   REJECTED  – authority rejects an invalid / out-of-scope complaint (terminal)
 *   REOPENED  – citizen disputes a resolution or authority reopens; re-enters field work
 *
 * Every transition is identified by an action and is permitted only for listed roles.
 * Resource-level checks (e.g. "the assigned worker", "the reporter") are enforced by the
 * services; this module answers "is this transition legal for this role at all?".
 */
import type { ComplaintStage, UserRole } from '../generated/prisma/enums.js';
import { forbidden, invalidTransition } from '../utils/errors.js';

export type TransitionAction =
  | 'AI_ANALYSIS_RECORDED'
  | 'TRIAGE_REVIEW'
  | 'ASSIGN_WORKER'
  | 'START_WORK'
  | 'SUBMIT_VERIFICATION'
  | 'APPROVE_RESOLUTION'
  | 'REJECT_RESOLUTION'
  | 'CITIZEN_CONFIRM'
  | 'CITIZEN_DISPUTE'
  | 'REJECT_COMPLAINT'
  | 'REOPEN'
  | 'CLOSE';

type Actor = UserRole | 'SYSTEM';

export interface TransitionRule {
  action: TransitionAction;
  from: readonly ComplaintStage[];
  to: ComplaintStage;
  roles: readonly Actor[];
}

const STAFF: readonly Actor[] = ['AUTHORITY', 'ADMIN'];

export const TRANSITIONS: readonly TransitionRule[] = [
  { action: 'AI_ANALYSIS_RECORDED', from: ['SUBMITTED'], to: 'AI_ANALYZED', roles: ['SYSTEM'] },
  { action: 'TRIAGE_REVIEW', from: ['SUBMITTED', 'AI_ANALYZED'], to: 'AUTHORITY_VERIFIED', roles: STAFF },
  {
    action: 'ASSIGN_WORKER',
    from: ['AUTHORITY_VERIFIED', 'REOPENED'],
    to: 'ASSIGNED_TO_FIELD',
    roles: STAFF,
  },
  { action: 'START_WORK', from: ['ASSIGNED_TO_FIELD'], to: 'IN_PROGRESS', roles: ['WORKER'] },
  { action: 'SUBMIT_VERIFICATION', from: ['IN_PROGRESS'], to: 'VERIFICATION_UPLOADED', roles: ['WORKER'] },
  { action: 'APPROVE_RESOLUTION', from: ['VERIFICATION_UPLOADED'], to: 'RESOLVED', roles: STAFF },
  { action: 'REJECT_RESOLUTION', from: ['VERIFICATION_UPLOADED'], to: 'IN_PROGRESS', roles: STAFF },
  { action: 'CITIZEN_CONFIRM', from: ['RESOLVED'], to: 'CLOSED', roles: ['CITIZEN'] },
  { action: 'CITIZEN_DISPUTE', from: ['RESOLVED'], to: 'REOPENED', roles: ['CITIZEN'] },
  {
    action: 'REJECT_COMPLAINT',
    from: ['SUBMITTED', 'AI_ANALYZED', 'AUTHORITY_VERIFIED'],
    to: 'REJECTED',
    roles: STAFF,
  },
  { action: 'REOPEN', from: ['RESOLVED', 'CLOSED'], to: 'REOPENED', roles: STAFF },
  { action: 'CLOSE', from: ['RESOLVED'], to: 'CLOSED', roles: STAFF },
];

/** Actions exposed through the generic POST /complaints/:id/transitions endpoint. */
export const GENERIC_TRANSITION_ACTIONS = ['REJECT_COMPLAINT', 'REOPEN', 'CLOSE'] as const;
export type GenericTransitionAction = (typeof GENERIC_TRANSITION_ACTIONS)[number];

export function findRule(action: TransitionAction): TransitionRule {
  const rule = TRANSITIONS.find((t) => t.action === action);
  if (!rule) throw new Error(`Unknown transition action ${action}`);
  return rule;
}

/**
 * Validates a transition. Throws 403 if the role may never perform the action and
 * 409 (INVALID_TRANSITION) if the complaint is in a stage the action cannot start from.
 * Returns the target stage.
 */
export function assertTransition(
  action: TransitionAction,
  from: ComplaintStage,
  actor: Actor,
): ComplaintStage {
  const rule = findRule(action);
  if (!rule.roles.includes(actor)) {
    throw forbidden(`Role ${actor} cannot perform ${action}`);
  }
  if (!rule.from.includes(from)) {
    throw invalidTransition(`Cannot perform ${action} while complaint is in stage ${from}`, {
      action,
      currentStage: from,
      allowedFrom: rule.from,
    });
  }
  return rule.to;
}

export function canTransition(action: TransitionAction, from: ComplaintStage, actor: Actor): boolean {
  const rule = findRule(action);
  return rule.roles.includes(actor) && rule.from.includes(from);
}

/** All actions currently available for a stage + role (used to drive UI buttons). */
export function availableActions(from: ComplaintStage, actor: Actor): TransitionAction[] {
  return TRANSITIONS.filter((t) => t.from.includes(from) && t.roles.includes(actor)).map((t) => t.action);
}
