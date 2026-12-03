import type {
  AuditLogEntry,
  CivicCategory,
  CivicComplaint,
  Department,
  PriorityTier,
  TicketStage,
} from '../types/civic';
import { MOCK_COMPLAINTS } from '../data/mockComplaints';

const flag = import.meta.env.VITE_USE_MOCK_API;
export const USE_MOCK_API = flag === undefined ? true : flag === 'true';
export const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL || import.meta.env.VITE_API_URL || 'http://localhost:4000/api/v1').replace(/\/$/, '');
const AT = 'citypulse_access_token';
const RT = 'citypulse_refresh_token';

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

export interface AuthTokens {
  accessToken: string;
  refreshToken: string;
}

export interface ApiUser {
  id: string;
  name: string;
  email: string;
  role: 'citizen' | 'authority' | 'worker' | 'admin';
  badgeId: string;
  department?: string;
  ulb?: string;
  ward?: string;
  phone?: string;
  preferences?: Record<string, unknown> & { city?: string };
  jurisdictions?: { municipality?: string | null; ward?: string | null }[];
}

export interface ComplaintInput {
  title?: string;
  description: string;
  reportedCategory?: CivicCategory;
  lat: number;
  lng: number;
  ward?: string;
  city?: string;
  state?: string;
  district?: string;
  pincode?: string;
  landmark?: string;
  images?: File[];
}

export function saveTokens(t: AuthTokens | null) {
  if (!t) {
    localStorage.removeItem(AT);
    localStorage.removeItem(RT);
    return;
  }
  localStorage.setItem(AT, t.accessToken);
  localStorage.setItem(RT, t.refreshToken);
}

export function getAccessToken() {
  return localStorage.getItem(AT);
}

async function refreshAccess() {
  const refreshToken = localStorage.getItem(RT);
  if (!refreshToken) return false;
  const res = await fetch(`${API_BASE_URL}/auth/refresh`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ refreshToken }),
  });
  if (!res.ok) {
    saveTokens(null);
    return false;
  }
  const body = await res.json() as { data?: { tokens?: AuthTokens } };
  if (!body.data?.tokens) return false;
  saveTokens(body.data.tokens);
  return true;
}

async function request<T>(path: string, init: RequestInit = {}, retry = true): Promise<T> {
  const token = getAccessToken();
  const headers = new Headers(init.headers);
  if (init.body && !(init.body instanceof FormData) && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }
  if (token) headers.set('Authorization', `Bearer ${token}`);
  if (init.method && ['POST', 'PATCH', 'PUT', 'DELETE'].includes(init.method.toUpperCase()) && token) {
    headers.set('Idempotency-Key', crypto.randomUUID());
  }
  let res: Response;
  try {
    res = await fetch(`${API_BASE_URL}${path}`, { ...init, headers });
  } catch {
    throw new Error('CityPulse API is unavailable. Check the backend URL and try again.');
  }
  if (res.status === 401 && retry && await refreshAccess()) return request<T>(path, init, false);
  const raw = await res.json().catch(() => null) as { data?: T; error?: { message?: string }; message?: string } | null;
  if (!res.ok) throw new Error(raw?.error?.message || raw?.message || `Request failed (${res.status})`);
  return raw && Object.hasOwn(raw, 'data') ? raw.data as T : raw as T;
}

export async function apiLogin(email: string, password: string) {
  const data = await request<{ user: ApiUser; tokens: AuthTokens }>('/auth/login', {
    method: 'POST',
    body: JSON.stringify({ email, password }),
  }, false);
  saveTokens(data.tokens);
  return data.user;
}

export async function apiRegister(name: string, email: string, password: string, ward?: string) {
  const data = await request<{ user: ApiUser; tokens: AuthTokens }>('/auth/register', {
    method: 'POST',
    body: JSON.stringify({ name, email, password, ward }),
  }, false);
  saveTokens(data.tokens);
  return data.user;
}

export async function apiMe() {
  return request<ApiUser>('/auth/me');
}

export async function apiLogout() {
  const refreshToken = localStorage.getItem(RT);
  try {
    await request('/auth/logout', { method: 'POST', body: JSON.stringify({ refreshToken }) }, false);
  } finally {
    saveTokens(null);
  }
}

export async function createComplaint(input: ComplaintInput) {
  const form = new FormData();
  Object.entries(input).forEach(([key, val]) => {
    if (key === 'images' || val === undefined || val === null || val === '') return;
    form.set(key, String(val));
  });
  input.images?.slice(0, 5).forEach((img) => form.append('photos', img));
  const data = await request<unknown>('/complaints', { method: 'POST', body: form });
  return mapComplaint(take(data) as Record<string, unknown>);
}

export async function startWorkOrder(id: string) {
  return request(`/work-orders/${encodeURIComponent(id)}/start`, { method: 'POST', body: '{}' });
}

export async function verifyRepair(id: string, notes: string, imgs: File[]) {
  const form = new FormData();
  form.set('notes', notes);
  imgs.slice(0, 5).forEach((img) => form.append('evidence', img));
  return request(`/work-orders/${encodeURIComponent(id)}/verification`, { method: 'POST', body: form });
}

export async function fetchComplaintTimeline(id: string) {
  return request(`/complaints/${encodeURIComponent(id)}/timeline`);
}

export async function fetchHotspots(params: URLSearchParams = new URLSearchParams()) {
  return request(`/geo/hotspots${params.size ? `?${params}` : ''}`);
}

export async function fetchWardAnalytics() {
  return request('/analytics/wards');
}

function take<T>(x: T | { data: T }): T {
  return x && typeof x === 'object' && 'data' in x ? x.data : x as T;
}

function mapComplaint(v: Record<string, unknown>): CivicComplaint {
  const stages: Record<string, TicketStage> = {
    'Submitted': 'Submitted', 'AI Analyzed': 'AI Analyzed', 'Authority Verified': 'Authority Verified',
    'Assigned to Field': 'Assigned to Field', 'In Progress': 'In Progress',
    'Verification Uploaded': 'Verification Uploaded', 'Resolved': 'Resolved', 'Closed': 'Closed',
    'Rejected': 'Rejected', 'Reopened': 'Reopened',
  };
  return {
    ...v,
    id: String(v.id),
    title: String(v.title ?? v.category ?? 'Civic report'),
    description: String(v.description ?? ''),
    category: String(v.category ?? 'Unclassified') as CivicCategory,
    department: (v.department ?? 'Roads & Public Works') as Department,
    priority: (v.priority ?? 'P3 Medium') as PriorityTier,
    stage: stages[String(v.stage)] ?? 'Submitted',
    ward: String(v.ward ?? ''),
    lat: Number(v.lat ?? 0),
    lng: Number(v.lng ?? 0),
    imageUrl: String(v.imageUrl ?? ''),
    imageUrls: Array.isArray(v.imageUrls) ? v.imageUrls.map(String) : [],
    afterImageUrl: String(v.afterImageUrl ?? ''),
    visionConfidence: Number(v.visionConfidence ?? 0),
    nlpConfidence: Number(v.nlpConfidence ?? 0),
    fusionScore: Number(v.fusionScore ?? 0),
    slaHoursRemaining: Number(v.slaHoursRemaining ?? 0),
    createdAt: String(v.createdAt ?? new Date().toISOString()),
    auditLogs: Array.isArray(v.auditLogs) ? v.auditLogs as AuditLogEntry[] : [],
  } as CivicComplaint;
}

export async function fetchAuthorityQueue(current?: CivicComplaint[]): Promise<CivicComplaint[]> {
  if (USE_MOCK_API) return current ?? MOCK_COMPLAINTS;
  const data = await request<unknown>('/authority/triage-queue?pageSize=100');
  const rows = Array.isArray(data) ? data : [];
  return rows.map((x) => mapComplaint(x as Record<string, unknown>));
}

export async function submitHitlDecision(payload: HitlDecisionPayload, complaint: CivicComplaint): Promise<CivicComplaint> {
  if (USE_MOCK_API) {
    const now = new Date().toISOString();
    const entry: AuditLogEntry = {
      timestamp: now,
      actor: `${payload.officerName} (${payload.officerBadgeId})`,
      action: payload.decision,
      previousValue: `${complaint.category} | ${complaint.department} | ${complaint.priority}`,
      newValue: `${payload.category} | ${payload.department} | ${payload.priority}`,
      reason: `${payload.reasonCode}${payload.notes ? `: ${payload.notes}` : ''}`,
    };
    const stage: TicketStage = complaint.stage === 'Submitted' || complaint.stage === 'AI Analyzed' ? 'Authority Verified' : complaint.stage;
    return { ...complaint, category: payload.category, department: payload.department, priority: payload.priority, stage, auditLogs: [entry, ...complaint.auditLogs] };
  }
  const data = await request<unknown>(`/complaints/${encodeURIComponent(payload.complaintId)}/triage`, { method: 'PATCH', body: JSON.stringify(payload) });
  return mapComplaint(take(data) as Record<string, unknown>);
}

export async function dispatchFieldCrew(payload: DispatchCrewPayload, complaint: CivicComplaint): Promise<CivicComplaint> {
  if (USE_MOCK_API) {
    const entry: AuditLogEntry = {
      timestamp: new Date().toISOString(), actor: `${payload.officerName} (${payload.officerBadgeId})`,
      action: 'advance', previousValue: complaint.stage, newValue: 'Assigned to Field', reason: `Dispatched to ${payload.crewId}`,
    };
    return { ...complaint, stage: 'Assigned to Field', auditLogs: [entry, ...complaint.auditLogs] };
  }
  const data = await request<unknown>(`/complaints/${encodeURIComponent(payload.complaintId)}/dispatch`, {
    method: 'POST', body: JSON.stringify(payload),
  });
  return mapComplaint(take(data) as Record<string, unknown>);
}
