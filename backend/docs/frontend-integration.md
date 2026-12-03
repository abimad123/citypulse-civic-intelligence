# Frontend integration guide

Reference inspected: sibling repository `citypulse-civic-intelligence` at commit `c1dffba` (`frontend/src/services/api.ts`, `types/auth.ts`, `types/civic.ts`, `App.tsx`, `context/AuthContext.tsx`, `components/auth/AuthModal.tsx`, `pages/CitizenPortal.tsx`, `pages/CitizenProfile.tsx`, `pages/AuthorityDashboard.tsx`, `pages/AuthorityProfile.tsx`, `pages/FieldWorkerPortal.tsx`, `pages/WorkerProfile.tsx`, `pages/GisHotspotMap.tsx`, `components/authority/HitlInspectionDrawer.tsx`, `components/worker/FieldExecutionDrawer.tsx`, `components/common/EvidencePhotoGallery.tsx`).

The frontend repository is not modified by the backend. This guide documents the exact compatibility matrix, backend compatibility endpoints added, and the remaining frontend changes required to switch from `USE_MOCK_API = true` to the live API.

---

## 1. Current frontend API vs mock-only workflows

### Implemented API calls (`frontend/src/services/api.ts`)

| Function              | Method & Path                          | Current Expectation                                  |
| --------------------- | -------------------------------------- | ---------------------------------------------------- |
| `fetchAuthorityQueue` | `GET /api/v1/complaints`               | Direct `CivicComplaint[]` array; no `Authorization`  |
| `submitHitlDecision`  | `PATCH /api/v1/complaints/:id/triage`  | Direct `CivicComplaint`; sends `HitlDecisionPayload` |
| `dispatchFieldCrew`   | `POST /api/v1/complaints/:id/dispatch` | Direct `CivicComplaint`; sends `DispatchCrewPayload` |

All three currently short-circuit when `export const USE_MOCK_API = true;`.

### Mock-only UI workflows (no `api.ts` call yet)

- **Auth (`AuthContext.tsx`, `AuthModal.tsx`)**: `DEMO_ACCOUNTS`, localStorage session, password never verified, role inferred from email substring (`gov.in`, `commissioner`, `crew`).
- **Citizen submission & tracking (`CitizenPortal.tsx`)**: builds `CivicComplaint` locally, runs deterministic keyword `useMemo` with hard-coded confidences (`0.95`, `0.88`, …), ward-only duplicate check, client-side citizen confirmation.
  | Citizen profile (`CitizenProfile.tsx`) | Updates React state/localStorage; `Civic Trust Score` (`96.8%`) is mock-only; allows editing `email` | Backed by `PATCH /users/me`, `PATCH /users/me/preferences` (supports all 7 languages including Malayalam, Tamil, Marathi), `GET /users/me/metrics`; `email` is immutable |
  | Authority/Worker profiles (`AuthorityProfile.tsx`, `WorkerProfile.tsx`) | Saves operational settings/wards to `localStorage`; hard-codes `avgTriage: '14m'`, `ssimMatch: '95.2%'`, `avgResolution: '3.4h'` | Identity & jurisdictions come from `GET /users/me` (admin-managed, not self-editable); metrics come from `GET /users/me/metrics` & `GET /authority/dashboard`; operational duty/vehicle toggles are frontend-only |
  | `duplicateCount` (`AuthorityDashboard.tsx`) | Falls back to same-ward + same-category count when `duplicateCount <= 1` | Derived from `DuplicateCandidate` links (`PENDING` + `CONFIRMED_DUPLICATE` within 100 m; excludes `NOT_DUPLICATE` and self). Value is `0` for isolated complaints |
  | Authority worker discovery (`AuthorityDashboard.tsx`, `HitlInspectionDrawer.tsx`) | Hard-coded `FIELD_CREWS` / `CREW_OPTIONS` (`CREW-SW-02`, etc.) | Use `GET /api/v1/authority/workers` (or `?complaintId=<uuid>`) for jurisdiction-scoped eligible workers |
- **Authority dashboard & analytics (`AuthorityDashboard.tsx`)**: computes counts/charts from in-memory `complaints`; hard-codes `slaRate: '98.4%'` (also hard-coded in `AppShell.tsx` header).
- **Field worker execution (`FieldWorkerPortal.tsx`, `FieldExecutionDrawer.tsx`)**: mutates in-memory `complaints` and `auditLogs` locally for start-work and after-photo proof.
- **GIS map (`GisHotspotMap.tsx`)**: builds cluster centroids, fairness ranking, and 7-day risk forecast locally from in-memory `complaints` + static `WARD_BIAS_FACTOR`.

---

## 2. Detailed compatibility matrix

| Dimension          | Latest Frontend (`c1dffba`)                                                                                                           | Backend (`/api/v1`)                                                                                              | Resolution / Status                                                                                                        |
| ------------------ | ------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------- |
| Base URL & Env     | `VITE_API_URL \|\| 'http://localhost:8000/api/v1'`                                                                                    | `PORT` configurable via `.env` (default `4000`; set `PORT=8000` when free)                                       | Set `PORT=8000` in backend `.env` or set `VITE_API_URL` in frontend `.env.local`                                           |
| Response Envelope  | Expects raw `CivicComplaint[]` or `CivicComplaint`                                                                                    | `{ success: true, data, meta? }` on every `/api/v1` route                                                        | **Frontend adjustment**: unwrap `body.data` in `api.ts` (preserves pagination `meta` & API stability)                      |
| Error Envelope     | Checks `res.ok`, throws status text                                                                                                   | `{ success: false, error: { code, message, details?, requestId } }`                                              | Parse `body.error.message` on non-2xx responses                                                                            |
| Auth Headers       | None sent in `api.ts`                                                                                                                 | `Authorization: Bearer <accessToken>` required on all protected routes                                           | Frontend must log in via `POST /auth/login` and attach Bearer token + handle 401 refresh                                   |
| Role Names         | `'citizen' \| 'authority' \| 'worker'`                                                                                                | `user.role` returns `'citizen' \| 'authority' \| 'worker' \| 'admin'` + `roleCode`                               | Compatible; frontend `UserRole` should allow `'admin'` or treat non-citizen/worker appropriately                           |
| Categories (5)     | `Pothole`, `Garbage Accumulation`, `Damaged Streetlight`, `Water Leakage`, `Drainage Problem`                                         | Exact same labels on `category`; codes on `categoryCode` + `UNKNOWN` -> `'Unclassified'`                         | Compatible; handle `'Unclassified'` when AI is disabled & citizen gave no hint                                             |
| Departments (5)    | `Roads & Public Works`, `Sanitation & Solid Waste`, `Electrical & Street Lighting`, `Water Supply & Pipelines`, `Drainage & Sewerage` | Exact same strings on `department`; `'Unassigned'` when outside service area                                     | Compatible; handle `'Unassigned'` in UI                                                                                    |
| Priority Tiers (4) | `P1 Critical`, `P2 High`, `P3 Medium`, `P4 Low`                                                                                       | Exact same labels on `priority` + `priorityCode`                                                                 | Fully compatible                                                                                                           |
| Lifecycle Stages   | 8 stages (`Submitted` … `Closed`)                                                                                                     | Exact same 8 labels on `stage` + `Rejected`, `Reopened` (`stageCode`)                                            | Add `'Rejected'` and `'Reopened'` to frontend `TicketStage` & style maps                                                   |
| Ticket ID vs UUID  | Mock `id` is `'TP-2024-1847'` / `'TKT-2026-…'`                                                                                        | `id` is UUID (used in URLs); `ticketNumber` is `'TKT-YYYY-NNNNNN'`                                               | Route API calls by `id`, display `ticketNumber` in tables/badges                                                           |
| HITL Triage Route  | `PATCH /complaints/:id/triage` (`HitlDecisionPayload`)                                                                                | Implemented as compatibility adapter delegating to `confirmTriage` / `overrideTriage`                            | Backend ready; `officerName`/`officerBadgeId` ignored (JWT actor used)                                                     |
| Dispatch Route     | `POST /complaints/:id/dispatch` (`DispatchCrewPayload` with `crewId`)                                                                 | Implemented as compatibility adapter resolving `crewId` (badgeId or UUID) and delegating to `assignWorker`       | Backend ready; `officerName`/`officerBadgeId` ignored; populate crew list from `GET /authority/workers?complaintId=<uuid>` |
| Audit Log Shape    | `{ timestamp, actor, action, previousValue, newValue, reason }`                                                                       | `auditLogs` populated in `GET /complaints/:id`, `PATCH /triage`, `POST /dispatch`; `[]` in `GET /complaints`     | Fetch `GET /complaints/:id` when opening `HitlInspectionDrawer` for full audit trail                                       |
| Image URLs         | `imageUrl`, `imageUrls?`, `afterImageUrl`                                                                                             | Signed `/api/v1/media/:id/content?exp=…&sig=…` on `imageUrl`, `imageUrls[]`, `afterImageUrl` (`''` when none)    | Compatible; prepend origin if needed when frontend runs on separate origin (`VITE_API_URL` origin)                         |
| Coordinates        | `lat: number`, `lng: number`                                                                                                          | Exact `lat`, `lng` numbers on complaint DTOs; GeoJSON `[lng, lat]` on `/geo/complaints`                          | Fully compatible                                                                                                           |
| SLA Fields         | `slaHoursRemaining: number`                                                                                                           | `slaHoursRemaining: number \| null`, `slaDueAt: string \| null`, `isOverdue: boolean`, `metSla: boolean \| null` | Handle `null` and negative `slaHoursRemaining` (overdue)                                                                   |
| AI Confidence      | `visionConfidence`, `nlpConfidence`, `fusionScore` (`number`, hard-coded)                                                             | `number \| null` — `null` unless `AI_PROVIDER=http` succeeded                                                    | **Required frontend fix**: guard `null` before `Math.round(score * 100)`                                                   |

### Note on Envelope Design Decision

The backend keeps the `{ success, data, meta }` envelope on `GET /api/v1/complaints`, `PATCH /api/v1/complaints/:id/triage`, and `POST /api/v1/complaints/:id/dispatch` instead of returning bare arrays/objects because:

1. Returning a bare array from `GET /api/v1/complaints` would break existing API consumers, integration tests, OpenAPI schemas, and discard pagination `meta` (`page`, `pageSize`, `total`, `totalPages`).
2. `frontend/src/services/api.ts` must already be edited to send `Authorization: Bearer <token>`, handle 401 refresh rotation, and disable `USE_MOCK_API`. Unwrapping `body.data` in one shared `apiRequest` helper keeps every endpoint uniform.

---

## 3. Environment configuration

Frontend `.env.local`:

```env
VITE_API_URL=http://localhost:8000/api/v1
```

Backend `.env`:

```env
PORT=8000
CORS_ORIGIN=http://localhost:5173
```

> If port `8000` is occupied on a developer machine, run the backend on `PORT=4000` (default) and set `VITE_API_URL=http://localhost:4000/api/v1`.

---

## 4. Authentication & token handling

### Endpoints

- `POST /api/v1/auth/register` — `{ name, email, password, ward?, phone? }` (always creates `CITIZEN`; password ≥ 8 chars with ≥ 1 letter and ≥ 1 digit)
- `POST /api/v1/auth/login` — `{ email, password }` → `{ success: true, data: { user, tokens } }`
- `POST /api/v1/auth/refresh` — `{ refreshToken }` → `{ success: true, data: { tokens } }` (**single-use rotation**; reusing an old refresh token revokes the entire session family)
- `POST /api/v1/auth/logout` — `{ refreshToken?, allSessions? }` (requires Bearer token)
- `GET /api/v1/auth/me` — returns `{ success: true, data: user }` (requires Bearer token)

### Token storage & refresh flow

- Store `accessToken` in React memory (not `localStorage`).
- Store `refreshToken` in `sessionStorage` and always replace it with `data.tokens.refreshToken` on every `/auth/refresh` response.
- On HTTP `401`: call `POST /auth/refresh` once; if it succeeds, retry the original request with the new `accessToken`; if it fails, clear session state and prompt sign-in.

### Minimal `apiRequest` helper for `frontend/src/services/api.ts`

```ts
export const API_BASE_URL = import.meta.env.VITE_API_URL || 'http://localhost:8000/api/v1';

let accessToken: string | null = null;
export const setAccessToken = (token: string | null) => {
  accessToken = token;
};

async function refreshSession(): Promise<boolean> {
  const refreshToken = sessionStorage.getItem('cp_refresh');
  if (!refreshToken) return false;
  const res = await fetch(`${API_BASE_URL}/auth/refresh`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ refreshToken }),
  });
  if (!res.ok) {
    sessionStorage.removeItem('cp_refresh');
    accessToken = null;
    return false;
  }
  const body = await res.json();
  accessToken = body.data.tokens.accessToken;
  sessionStorage.setItem('cp_refresh', body.data.tokens.refreshToken);
  return true;
}

export async function apiRequest<T>(path: string, init: RequestInit = {}, retry = true): Promise<T> {
  const headers = new Headers(init.headers);
  if (accessToken) headers.set('Authorization', `Bearer ${accessToken}`);
  if (init.body && !(init.body instanceof FormData) && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }
  const res = await fetch(`${API_BASE_URL}${path}`, { ...init, headers });
  if (res.status === 401 && retry && (await refreshSession())) {
    return apiRequest<T>(path, init, false);
  }
  const body = await res.json();
  if (!res.ok || !body.success) {
    throw new Error(body?.error?.message || `API request failed: ${res.status}`);
  }
  return body.data as T;
}
```

> **Note on media URLs**: `imageUrl`, `imageUrls[]`, and `afterImageUrl` are returned as root-relative paths (`/api/v1/media/:id/content?exp=…&sig=…`). When the frontend runs on Vite (`:5173`) and backend on `:8000` (or `:4000`), prepend `new URL(API_BASE_URL).origin` when rendering `<img src>` if the URL starts with `/`.

---

## 5. Exact request & response examples

### Login (`POST /api/v1/auth/login`)

Request:

```json
{
  "email": "commissioner@citypulse-demo.example.com",
  "password": "<SEED_DEMO_PASSWORD>"
}
```

Response (`200`):

```json
{
  "success": true,
  "data": {
    "user": {
      "id": "uuid",
      "name": "Harpreet Singh",
      "email": "commissioner@citypulse-demo.example.com",
      "role": "authority",
      "roleCode": "AUTHORITY",
      "status": "ACTIVE",
      "badgeId": "MC-OFF-08",
      "department": "All Departments",
      "ward": "All Wards"
    },
    "tokens": {
      "accessToken": "eyJ...",
      "tokenType": "Bearer",
      "expiresIn": 900,
      "refreshToken": "...",
      "refreshTokenExpiresAt": "2026-12-09T..."
    }
  }
}
```

### List Complaints (`GET /api/v1/complaints`)

Response (`200`):

```json
{
  "success": true,
  "data": [
    {
      "id": "uuid",
      "ticketNumber": "TKT-2026-000001",
      "title": "Pothole reported near Gol Market Chowk",
      "description": "Deep pothole near the Gill Road market crossing...",
      "category": "Pothole",
      "categoryCode": "POTHOLE",
      "department": "Roads & Public Works",
      "departmentId": "uuid",
      "priority": "P2 High",
      "priorityCode": "P2_HIGH",
      "stage": "Submitted",
      "stageCode": "SUBMITTED",
      "ward": "Model Town",
      "lat": 30.9029,
      "lng": 75.8589,
      "imageUrl": "/api/v1/media/uuid/content?exp=...&sig=...",
      "imageUrls": ["/api/v1/media/uuid/content?exp=...&sig=..."],
      "afterImageUrl": "",
      "visionConfidence": null,
      "nlpConfidence": null,
      "fusionScore": null,
      "slaHoursRemaining": 24,
      "isOverdue": false,
      "duplicateCount": 0,
      "createdAt": "2026-12-01T10:00:00.000Z",
      "auditLogs": []
    }
  ],
  "meta": { "page": 1, "pageSize": 20, "total": 1, "totalPages": 1 }
}
```

### HITL Triage (`PATCH /api/v1/complaints/:id/triage`)

Request (`HitlDecisionPayload`):

```json
{
  "complaintId": "uuid",
  "decision": "override",
  "category": "Pothole",
  "department": "Roads & Public Works",
  "priority": "P1 Critical",
  "reasonCode": "SEVERITY_ESCALATED_SAFETY",
  "notes": "On school bus route",
  "officerName": "Ignored by backend",
  "officerBadgeId": "Ignored by backend"
}
```

- When `decision === "override"`, a reason (via `reason`, `notes`, or non-confirm `reasonCode`, ≥ 5 chars) and at least one field (`category`, `department`, `departmentId`, `priority`) are required (`400` otherwise).
- When `decision === "confirm"`, supplying a modified `category`, `department`, or `priority` is rejected (`400`).
- `officerName` and `officerBadgeId` are never trusted; the audit trail records the verified JWT user.
- Response (`200`): `{ "success": true, "data": { ...ComplaintDetailDto } }` with `stage: "Authority Verified"`, `auditLogs: [...]`, and `availableActions`.

### Crew Dispatch (`POST /api/v1/complaints/:id/dispatch`)

Request (`DispatchCrewPayload`):

```json
{
  "complaintId": "uuid",
  "crewId": "CREW-RD-04",
  "officerName": "Ignored by backend",
  "officerBadgeId": "Ignored by backend"
}
```

- `crewId` accepts a worker's `badgeId` (e.g. `CREW-RD-04`) or a `workerId` UUID.
- Note: Seeded sanitation worker badge is `CREW-SN-02` (frontend `HitlInspectionDrawer.tsx` currently hardcodes `CREW-SW-02`). Populate the crew `<select>` from `GET /api/v1/authority/workers` (optionally `?complaintId=<uuid>` for eligible workers covering that complaint; `{ id, name, badgeId, department, ward, jurisdictions }`). Scoped `GET /api/v1/admin/workers` also remains supported.
- Response (`200`): `{ "success": true, "data": { ...ComplaintDetailDto } }` with `stage: "Assigned to Field"` and `workOrders: [...]`.

---

## 6. Required frontend TypeScript & UI changes

1. **`frontend/src/types/civic.ts`**:
   - Allow `visionConfidence: number | null`, `nlpConfidence: number | null`, `fusionScore: number | null`, `slaHoursRemaining: number | null`.
   - Add `'Rejected' | 'Reopened'` to `TicketStage`, `'Unclassified'` to `CivicCategory` (or display fallback), `'Unassigned'` to `Department`.
   - Add optional `ticketNumber?: string`, `categoryCode?: string`, `priorityCode?: string`, `stageCode?: string`, `slaDueAt?: string | null`, `isOverdue?: boolean`.
   - Reference backend types in [`docs/frontend-types.ts`](frontend-types.ts).
2. **Null AI confidence rendering** (`AuthorityDashboard.tsx`, `HitlInspectionDrawer.tsx`, `CitizenPortal.tsx`):
   - Replace `Math.round(c.fusionScore * 100)` with a null-safe helper:

     ```ts
     const formatPct = (v: number | null | undefined) =>
       v == null ? 'Not assessed' : `${Math.round(v * 100)}%`;
     ```

   - In `AuthorityDashboard.tsx`, guard `lowConf` filter against `null` (`c.fusionScore !== null && c.fusionScore < 0.8`) and handle `null` in `wardBreakdown` mean fusion calculation.
3. **Citizen & Worker workflows**:
   - **Citizen submit**: keep original `File`/`Blob` objects in `CitizenPortal.tsx`, post `multipart/form-data` to `POST /api/v1/complaints` with `Idempotency-Key`.
   - **Duplicate check**: call `GET /api/v1/complaints/duplicate-candidates?lat=...&lng=...&category=...`.
   - **Citizen confirm/dispute**: call `POST /api/v1/complaints/:id/resolution-review` with `{ decision: 'CONFIRM' | 'DISPUTE', comment }`.
   - **Worker queue**: fetch `GET /api/v1/work-orders`; run `POST /api/v1/work-orders/:id/accept`, `POST /api/v1/work-orders/:id/start`, `POST /api/v1/work-orders/:id/progress`, `POST /api/v1/work-orders/:id/verification` (multipart `evidence` file + `notes`). Note: `WorkOrder` has its own `id` (`wo.id`), distinct from `complaint.id`.
4. **GIS, Profiles & Analytics**:
   - Replace hardcoded `98.4%` in `AppShell.tsx` and `AuthorityDashboard.tsx` with `GET /api/v1/authority/dashboard` (`sla.complianceRate`, which is `null` when no resolved complaints exist).
   - Fetch MapLibre GeoJSON from `GET /api/v1/geo/complaints` and DBSCAN clusters from `GET /api/v1/geo/hotspots`.
   - Update `AuthorityDashboard.tsx` (`getDuplicateCount`): the backend `duplicateCount` counts linked `DuplicateCandidate` rows (`status !== 'NOT_DUPLICATE'`, `0` when isolated), whereas the UI currently checks `c.duplicateCount && c.duplicateCount > 1` before falling back to same-ward + same-category matching. When live mode is enabled, render `c.duplicateCount > 0` (either `{c.duplicateCount} linked duplicate(s)` or `{c.duplicateCount + 1} citizen reports`) and remove the client-side heuristic.
   - Load role-specific profile metrics for `CitizenProfile.tsx`, `AuthorityProfile.tsx`, and `WorkerProfile.tsx` from `GET /api/v1/users/me/metrics` (`averageResolutionHours` for workers, `triageOverrides` / `averageTriageHours` for authority) and `GET /api/v1/authority/dashboard`.

---

## 7. Safe procedure for disabling mock mode

1. Start PostgreSQL 16 + PostGIS 3.4 (`docker compose up -d db`), run `npm run db:deploy && npm run db:seed`, and start the backend on port `8000` (or `4000`).
2. Create `frontend/.env.local` with `VITE_API_URL=http://localhost:8000/api/v1` (matching backend `PORT`).
3. Update `frontend/src/types/civic.ts` and confidence renderers for null-safety (`visionConfidence`, `nlpConfidence`, `fusionScore`, `slaHoursRemaining`).
4. Replace `AuthContext.tsx` demo-only login/register with `POST /auth/login`, `POST /auth/register`, `POST /auth/refresh`, `POST /auth/logout`, `GET /auth/me` (removing email-domain role inference).
5. Update `frontend/src/services/api.ts` to use `apiRequest` (Bearer token + `.data` unwrapping), and load detail (`GET /complaints/:id`) when opening drawers so `auditLogs` and `availableActions` are populated.
6. Switch `USE_MOCK_API = false` (or `import.meta.env.VITE_USE_MOCK_API === 'true'`) and test end-to-end with seeded accounts (`SEED_DEMO_PASSWORD`).
