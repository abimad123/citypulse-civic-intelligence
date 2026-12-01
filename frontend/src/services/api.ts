import type {
  AuditLogEntry,
  CivicCategory,
  CivicComplaint,
  Department,
  PriorityTier,
  TicketStage,
} from '../types/civic';
import { MOCK_COMPLAINTS } from '../data/mockComplaints';

export const USE_MOCK_API = true;
export const API_BASE_URL = import.meta.env.VITE_API_URL || 'http://localhost:8000/api/v1';

export interface HitlDecisionPayload {
  complaintId: string;
  decision: 'confirm' | 'override';
  category: CivicCategory;
  department: Department;
  priority: PriorityTier;
  reasonCode: string;
  notes: string;
  officerName: string;
  officerBadgeId: string;
}

export interface DispatchCrewPayload {
  complaintId: string;
  crewId: string;
  officerName: string;
  officerBadgeId: string;
}

export async function fetchAuthorityQueue(current?: CivicComplaint[]): Promise<CivicComplaint[]> {
  if (USE_MOCK_API) {
    return Promise.resolve(current ?? MOCK_COMPLAINTS);
  }

  const res = await fetch(`${API_BASE_URL}/complaints`, {
    method: 'GET',
    headers: { 'Content-Type': 'application/json' },
  });

  if (!res.ok) {
    throw new Error(`Failed to fetch complaints: ${res.status}`);
  }

  return res.json() as Promise<CivicComplaint[]>;
}

export async function submitHitlDecision(
  payload: HitlDecisionPayload,
  complaint: CivicComplaint
): Promise<CivicComplaint> {
  if (USE_MOCK_API) {
    const now = new Date().toISOString();
    const prevSummary = `${complaint.category} | ${complaint.department} | ${complaint.priority}`;
    const nextSummary = `${payload.category} | ${payload.department} | ${payload.priority}`;
    const entry: AuditLogEntry = {
      timestamp: now,
      actor: `${payload.officerName} (${payload.officerBadgeId})`,
      action: payload.decision,
      previousValue: prevSummary,
      newValue: nextSummary,
      reason: `${payload.reasonCode}${payload.notes ? `: ${payload.notes}` : ''}`,
    };

    const nextStage: TicketStage =
      complaint.stage === 'Submitted' || complaint.stage === 'AI Analyzed'
        ? 'Authority Verified'
        : complaint.stage;

    return Promise.resolve({
      ...complaint,
      category: payload.category,
      department: payload.department,
      priority: payload.priority,
      stage: nextStage,
      auditLogs: [entry, ...complaint.auditLogs],
    });
  }

  const res = await fetch(`${API_BASE_URL}/complaints/${encodeURIComponent(payload.complaintId)}/triage`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });

  if (!res.ok) {
    throw new Error(`Failed to submit triage decision: ${res.status}`);
  }

  return res.json() as Promise<CivicComplaint>;
}

export async function dispatchFieldCrew(
  payload: DispatchCrewPayload,
  complaint: CivicComplaint
): Promise<CivicComplaint> {
  if (USE_MOCK_API) {
    const now = new Date().toISOString();
    const entry: AuditLogEntry = {
      timestamp: now,
      actor: `${payload.officerName} (${payload.officerBadgeId})`,
      action: 'advance',
      previousValue: complaint.stage,
      newValue: 'Assigned to Field',
      reason: `Dispatched to ${payload.crewId}`,
    };

    return Promise.resolve({
      ...complaint,
      stage: 'Assigned to Field',
      auditLogs: [entry, ...complaint.auditLogs],
    });
  }

  const res = await fetch(`${API_BASE_URL}/complaints/${encodeURIComponent(payload.complaintId)}/dispatch`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });

  if (!res.ok) {
    throw new Error(`Failed to dispatch field crew: ${res.status}`);
  }

  return res.json() as Promise<CivicComplaint>;
}
