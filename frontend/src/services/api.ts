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
const rawBase = import.meta.env.VITE_API_BASE_URL?.trim() || import.meta.env.VITE_API_URL?.trim();
const forceLive = import.meta.env.PROD || Boolean(rawBase);
const base = (rawBase || 'http://localhost:4000').replace(/(?:\/api\/v1)+\/?$/i, '').replace(/\/+$/, '');
export const USE_MOCK_API = !forceLive && (flag === undefined || flag === 'true');
export const API_BASE_URL = `${base}/api/v1`;
const API_ORIGIN = new URL(API_BASE_URL).origin;
const AT = 'citypulse_access_token';
const RT = 'citypulse_refresh_token';

function apiError(raw: { data?: unknown; error?: { message?: string; details?: unknown }; message?: string } | null, status: number, method: string, path: string) {
  const msg = raw?.error?.message || raw?.message || `Request failed (${status})`;
  const details = Array.isArray(raw?.error?.details)
    ? raw.error.details.flatMap((item) => {
      if (!item || typeof item !== 'object') return [];
      const issue = item as { path?: unknown; message?: unknown };
      return [
        [typeof issue.path === 'string' && issue.path ? issue.path : '', typeof issue.message === 'string' ? issue.message : '']
          .filter(Boolean)
          .join(': '),
      ].filter(Boolean);
    })
    : [];
  const info = details.length ? `: ${details.join('; ')}` : '';
  return new Error(`${method} ${path} failed (${status}): ${msg}${info}`);
}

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
  workerId?: string;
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

export interface ProfileInput {
  name: string;
  phone: string | null;
  preferredLanguage: string;
  state: string;
  district: string;
  city: string;
  ward: string;
  pincode: string;
  landmark: string;
  smsWhatsappAlerts: boolean;
  autoStripMetadata: boolean;
}

export type StaffRole = 'AUTHORITY' | 'WORKER' | 'ADMIN';

export interface StaffRow {
  id: string;
  badgeId: string;
  name: string;
  email: string;
  role: StaffRole;
  department: string | null;
  ward: string | null;
  createdAt: string;
}

export interface StaffDirectoryData {
  items: StaffRow[];
  options: {
    municipalities: { id: string; name: string; state: string }[];
    departments: { id: string; name: string; municipalityId: string }[];
    wards: { id: string; name: string; municipalityId: string }[];
  };
}

export interface StaffCreateInput {
  name: string;
  email: string;
  password: string;
  role: StaffRole;
  municipalityId?: string;
  departmentId?: string;
  wardId?: string;
  phone?: string;
}

export interface NewMunicipalityInput {
  code: string;
  name: string;
  state: string;
  district?: string;
  centerLatitude: number;
  centerLongitude: number;
  serviceRadiusMetres: number;
}

export interface NewWardInput {
  municipalityId: string;
  code: string;
  name: string;
  pincode?: string;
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
  issueDuration?: string;
  contactPhone?: string;
  allowCallVerification?: boolean;
  nearSchoolOrHospital?: boolean;
  trafficBlocked?: boolean;
  openHazard?: boolean;
  images?: File[];
}

export interface PageInfo {
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
}

export interface PageRows<T> {
  items: T[];
  pagination?: PageInfo;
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

export function isProtectedMediaUrl(url: string): boolean {
  try {
    const parsed = new URL(url, API_BASE_URL);
    const apiPath = new URL(API_BASE_URL).pathname.replace(/\/$/, '');
    return parsed.origin === API_ORIGIN && parsed.pathname.startsWith(`${apiPath}/media/`);
  } catch {
    return false;
  }
}

/** Loads protected evidence with the current bearer token for use in an <img> blob URL. */
export async function fetchMediaObjectUrl(url: string): Promise<string> {
  if (!isProtectedMediaUrl(url)) throw new Error('Invalid evidence URL');
  let token = getAccessToken();
  if (!token) throw new Error('Sign in to view this evidence');
  let response = await fetch(url, { headers: { Authorization: `Bearer ${token}` } });
  if (response.status === 401 && await refreshAccess()) {
    token = getAccessToken();
    if (!token) throw new Error('Sign in to view this evidence');
    response = await fetch(url, { headers: { Authorization: `Bearer ${token}` } });
  }
  if (!response.ok) throw new Error('Evidence is unavailable or you do not have access');
  return URL.createObjectURL(await response.blob());
}

export function resolveMediaUrl(url: string): string {
  const val = url.trim();
  if (!val) return '';
  try {
    return new URL(val, `${API_ORIGIN}/`).toString();
  } catch {
    return '';
  }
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
    throw new Error(`CityPulse API is unreachable at ${API_BASE_URL}. Check VITE_API_BASE_URL, backend availability, and CORS settings.`);
  }
  if (res.status === 401 && retry && await refreshAccess()) return request<T>(path, init, false);
  const raw = await res.json().catch(() => null) as { data?: T; error?: { message?: string; details?: unknown }; message?: string } | null;
  if (!res.ok) throw apiError(raw, res.status, init.method?.toUpperCase() ?? 'GET', path);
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

export interface RegistrationInput {
  fullName: string;
  email: string;
  password: string;
  phone: string;
  pincode: string;
  latitude?: number;
  longitude?: number;
  dpdpConsent: true;
}

export async function apiInitiateRegistration(input: RegistrationInput) {
  return request<{ message: string }>('/auth/register/initiate', {
    method: 'POST',
    body: JSON.stringify(input),
  }, false);
}

export async function apiVerifyRegistration(email: string, otp: string) {
  const data = await request<{ user: ApiUser; tokens: AuthTokens }>('/auth/register/verify', {
    method: 'POST',
    body: JSON.stringify({ email, otp }),
  }, false);
  saveTokens(data.tokens);
  return data.user;
}

export async function apiForgotPassword(email: string) {
  return request<{ message: string }>('/auth/forgot-password', {
    method: 'POST',
    body: JSON.stringify({ email }),
  }, false);
}

export async function apiResetPassword(email: string, otp: string, newPassword: string) {
  return request<{ message: string }>('/auth/reset-password', {
    method: 'POST',
    body: JSON.stringify({ email, otp, newPassword }),
  }, false);
}

export async function apiMe() {
  return request<ApiUser>('/auth/me');
}

export async function apiUpdateProfile(input: ProfileInput) {
  return request<ApiUser>('/auth/profile', {
    method: 'PATCH',
    body: JSON.stringify(input),
  }, false);
}

export async function fetchStaffDirectory() {
  return request<StaffDirectoryData>('/auth/staff');
}

export async function createStaffAccount(input: StaffCreateInput) {
  return request<StaffRow>('/auth/staff', {
    method: 'POST',
    body: JSON.stringify(input),
  }, false);
}

export async function fetchTicketMessages(id: string) {
  return request<{ id: string; senderId: string; senderRole: string; senderName: string; text: string; timestamp: string }[]>(`/complaints/${id}/messages`);
}

export async function sendTicketMessage(id: string, text: string) {
  return request<{ id: string; senderId: string; senderRole: string; senderName: string; text: string; timestamp: string }>(`/complaints/${id}/messages`, { method: 'POST', body: JSON.stringify({ text }) }, false);
}

export async function savePushSubscription(sub: PushSubscription) {
  return request('/notifications/push-subscriptions', {
    method: 'POST',
    body: JSON.stringify(sub.toJSON()),
  }, false);
}

export async function fetchPushPublicKey() {
  return request<{ publicKey: string | null }>('/notifications/push-public-key');
}

export async function removePushSubscription(endpoint: string) {
  return request('/notifications/push-subscriptions', { method: 'DELETE', body: JSON.stringify({ endpoint }) }, false);
}

export async function createMunicipality(input: NewMunicipalityInput) {
  return request<{ id: string; name: string; state: string }>('/admin/municipalities', { method: 'POST', body: JSON.stringify(input) }, false);
}

export async function createWard(input: NewWardInput) {
  return request<{ id: string; name: string; municipalityId: string }>('/admin/wards', { method: 'POST', body: JSON.stringify(input) }, false);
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

export async function addWorkOrderProgress(id: string, note: string) {
  return request(`/work-orders/${encodeURIComponent(id)}/progress`, {
    method: 'POST',
    body: JSON.stringify({ note, photoKind: 'PROGRESS' }),
  });
}

export async function acceptWorkOrder(id: string) {
  return request(`/work-orders/${encodeURIComponent(id)}/accept`, { method: 'POST', body: '{}' });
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

export async function fetchComplaintDetail(id: string) {
  const data = await request<Record<string, unknown>>(`/complaints/${encodeURIComponent(id)}`);
  return mapComplaint(data);
}

export async function reviewRepairVerification(id: string, decision: 'APPROVE' | 'REJECT', comment = '') {
  await request<Record<string, unknown>>(`/complaints/${encodeURIComponent(id)}/verification-review`, {
    method: 'POST',
    body: JSON.stringify({ decision, ...(comment.trim() ? { comment: comment.trim() } : {}) }),
  });
  if (decision === 'APPROVE') {
    await request(`/complaints/${encodeURIComponent(id)}/transitions`, {
      method: 'POST',
      body: JSON.stringify({ action: 'CLOSE', reason: comment.trim() || 'Repair proof approved and ticket closed by authority.' }),
    });
  }
  return fetchComplaintDetail(id);
}

export async function fetchComplaints(): Promise<PageRows<CivicComplaint>> {
  if (USE_MOCK_API) return { items: MOCK_COMPLAINTS };
  const { rows, meta } = await requestRows('/complaints?pageSize=100');
  return { items: rows.map((x) => mapComplaint(x)), pagination: meta };
}

export async function fetchAuthorityQueuePage(): Promise<PageRows<CivicComplaint>> {
  if (USE_MOCK_API) return { items: MOCK_COMPLAINTS };
  const { rows, meta } = await requestRows('/authority/triage-queue?pageSize=100');
  return { items: rows.map((x) => mapComplaint(x)), pagination: meta };
}

export async function fetchAuthorityWorkers() {
  const data = await request<unknown>('/authority/workers');
  return Array.isArray(data) ? data as Record<string, unknown>[] : [];
}

export async function fetchWorkOrders(): Promise<PageRows<CivicComplaint>> {
  if (USE_MOCK_API) return { items: MOCK_COMPLAINTS };
  const { rows, meta } = await requestRows('/work-orders?pageSize=100');
  const items = await Promise.all(rows.map(async (row) => {
    const c = row.complaint && typeof row.complaint === 'object' ? row.complaint as Record<string, unknown> : {};
    const status = String(row.status ?? 'ASSIGNED');
    const stages: Record<string, TicketStage> = {
      ASSIGNED: 'Assigned to Field', ACCEPTED: 'Assigned to Field', IN_PROGRESS: 'In Progress',
      SUBMITTED_FOR_VERIFICATION: 'Verification Uploaded', APPROVED: 'Resolved', REWORK_REQUIRED: 'In Progress',
    };
    let detail: Record<string, unknown> = {};
    if (c.id) {
      try { detail = await request<Record<string, unknown>>(`/complaints/${encodeURIComponent(String(c.id))}`); } catch { detail = {}; }
    }
    const media = Array.isArray(detail.media) ? detail.media as Record<string, unknown>[] : [];
    const photos = media.filter((m) => m.kind === 'REPORT_PHOTO').map((m) => String(m.url ?? '')).filter(Boolean);
    const after = [...media].reverse().find((m) => m.kind === 'AFTER_PHOTO');
    return { ...mapComplaint({ ...c, ...detail, imageUrl: photos[0] ?? '', imageUrls: photos, afterImageUrl: String(after?.url ?? '') }), id: String(c.id ?? ''), workOrderId: String(row.id ?? ''), workOrderStatus: status, stage: stages[status] ?? 'Assigned to Field' };
  }));
  return { items, pagination: meta };
}

async function requestRows(path: string, retry = true) {
  const token = getAccessToken();
  const headers = new Headers();
  if (token) headers.set('Authorization', `Bearer ${token}`);
  let res: Response;
  try {
    res = await fetch(`${API_BASE_URL}${path}`, { headers });
  } catch {
    throw new Error('CityPulse API is unavailable. Check the backend URL and try again.');
  }
  const raw = await res.json().catch(() => null) as { data?: unknown; meta?: PageInfo; error?: { message?: string; details?: unknown } } | null;
  if (res.status === 401 && retry && await refreshAccess()) return requestRows(path, false);
  if (!res.ok) throw apiError(raw, res.status, 'GET', path);
  const body = raw?.data as unknown;
  const box = body && typeof body === 'object' && !Array.isArray(body) ? body as { items?: unknown[]; pagination?: PageInfo; meta?: PageInfo } : null;
  const rows = Array.isArray(body) ? body : Array.isArray(box?.items) ? box.items : [];
  return { rows: rows as Record<string, unknown>[], meta: raw?.meta ?? box?.pagination ?? box?.meta };
}

export async function fetchHotspots(params: URLSearchParams = new URLSearchParams()) {
  return request(`/geo/hotspots${params.size ? `?${params}` : ''}`);
}

export async function fetchGeoComplaints(params: URLSearchParams = new URLSearchParams()) {
  return request<Record<string, unknown>>(`/geo/complaints${params.size ? `?${params}` : ''}`);
}

export async function fetchWardAnalytics() {
  return request('/analytics/wards');
}

export async function fetchSlaAnalytics() {
  return request('/analytics/sla');
}

export async function fetchAuthorityAnalytics() {
  return request('/authority/dashboard');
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
  const orders = Array.isArray(v.workOrders) ? v.workOrders as Record<string, unknown>[] : [];
  const active = orders.find((w) => w.status !== 'CANCELLED') ?? orders[0];
  const latest = active && typeof active.instructions === 'string' && active.instructions.trim() ? active : undefined;
  const worker = active?.worker && typeof active.worker === 'object' ? active.worker as Record<string, unknown> : {};
  const media = Array.isArray(v.media) ? v.media as Record<string, unknown>[] : [];
  const afterImgs = media.filter((m) => m.kind === 'AFTER_PHOTO').map((m) => resolveMediaUrl(String(m.url ?? ''))).filter(Boolean);
  return {
    ...v,
    id: String(v.id),
    ticketNumber: String(v.ticketNumber ?? ''),
    officerNotes: typeof v.officerNotes === 'string' ? v.officerNotes : typeof latest?.instructions === 'string' ? latest.instructions : null,
    workOrderId: typeof active?.id === 'string' ? active.id : undefined,
    workOrderStatus: typeof active?.status === 'string' ? active.status : undefined,
    title: String(v.title ?? v.category ?? 'Civic report'),
    description: String(v.description ?? ''),
    category: String(v.category ?? 'Unclassified') as CivicCategory,
    department: (v.department ?? 'Roads & Public Works') as Department,
    priority: (v.priority ?? 'P3 Medium') as PriorityTier,
    stage: stages[String(v.stage)] ?? 'Submitted',
    ward: String(v.ward ?? ''),
    lat: Number(v.lat ?? v.latitude ?? 0),
    lng: Number(v.lng ?? v.longitude ?? 0),
    imageUrl: resolveMediaUrl(String(v.imageUrl ?? '')),
    imageUrls: Array.isArray(v.imageUrls) ? v.imageUrls.map((x) => resolveMediaUrl(String(x))).filter(Boolean) : [],
    afterImageUrl: resolveMediaUrl(String(v.afterImageUrl ?? afterImgs[0] ?? '')),
    afterImageUrls: Array.isArray(v.afterImageUrls) ? v.afterImageUrls.map((x) => resolveMediaUrl(String(x))).filter(Boolean) : afterImgs,
    completionNotes: typeof active?.completionNotes === 'string' ? active.completionNotes : null,
    assignedWorkerName: typeof worker.name === 'string' ? worker.name : null,
    assignedWorkerBadgeId: typeof worker.badgeId === 'string' ? worker.badgeId : null,
    visionConfidence: safeNum(v.visionConfidence ?? v.aiConfidence),
    nlpConfidence: safeNum(v.nlpConfidence),
    fusionScore: safeNum(v.fusionScore),
    textUrgency: safeNum(v.textUrgency),
    overallScore: safeNum(v.overallScore ?? v.fusionScore),
    slaHoursRemaining: safeNum(v.slaHoursRemaining),
    slaDeadline: typeof v.slaDueAt === 'string' ? v.slaDueAt : null,
    resolvedAt: typeof v.resolvedAt === 'string' ? v.resolvedAt : null,
    closedAt: typeof v.closedAt === 'string' ? v.closedAt : null,
    metSla: typeof v.metSla === 'boolean' ? v.metSla : null,
    createdAt: String(v.createdAt ?? new Date().toISOString()),
    auditLogs: Array.isArray(v.auditLogs) ? v.auditLogs as AuditLogEntry[] : Array.isArray(v.auditTrail) ? v.auditTrail as AuditLogEntry[] : [],
  } as CivicComplaint;
}

function safeNum(v: unknown): number | null {
  const n = typeof v === 'number' ? v : typeof v === 'string' && v.trim() ? Number(v) : NaN;
  return Number.isFinite(n) ? n : null;
}

export async function fetchAuthorityQueue(current?: CivicComplaint[]): Promise<CivicComplaint[]> {
  if (USE_MOCK_API) return current ?? MOCK_COMPLAINTS;
  return (await fetchAuthorityQueuePage()).items;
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

export interface ContactInquiry {
  name: string; email: string; topic: 'portal-account' | 'sla-escalation' | 'privacy-request' | 'municipal-onboarding'; ticketId?: string; message: string;
}

export async function apiContactInquiry(input: ContactInquiry) {
  return request<{ message: string }>('/contact', { method: 'POST', body: JSON.stringify(input) }, false);
}
