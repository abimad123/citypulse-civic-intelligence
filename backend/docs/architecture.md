# Architecture

CityPulse backend is a **modular monolith**: one deployable Node.js/Express process, one PostgreSQL + PostGIS database, with code organised into domain modules that talk to each other through service functions (not HTTP). No message brokers, caches or microservices are required for the core workflow.

## System context

```mermaid
flowchart LR
  subgraph Clients
    FE[React + Vite frontend<br/>citizen / authority / worker / GIS]
    PM[Postman / scripts]
  end
  subgraph API["CityPulse API (Express 5, TypeScript)"]
    MW[Middleware<br/>helmet · CORS · rate limit · request id · pino]
    AUTH[auth / users / admin]
    CMP[complaints · workflow · work-orders]
    ENG[priority engine · routing · SLA]
    GEO[gis · analytics]
    NOTE[notifications · audit]
    MEDIA[media]
  end
  DB[(PostgreSQL 16<br/>+ PostGIS 3.4)]
  ST[(Storage adapter<br/>local disk today)]
  AI[[External AI inference service<br/>owned by AI/ML teammate]]
  FE -->|HTTPS JSON / multipart, Bearer JWT| MW
  PM --> MW
  MW --> AUTH & CMP & GEO & NOTE & MEDIA
  CMP --> ENG
  CMP -->|AI adapter: disabled / fixture / http| AI
  AUTH & CMP & ENG & GEO & NOTE --> DB
  MEDIA --> ST
```

## Request pipeline

`pino-http (request id) → helmet → CORS allow-list → JSON body limit → global rate limit → route → authenticate (JWT + live DB account check) → requireRole → [multer] → [idempotency] → controller (zod validation) → service (resource-level access + transaction) → envelope`. Errors are mapped centrally to `{ success:false, error:{ code, message, details?, requestId } }`; stack traces are never returned in production.

## Module map

| Module                                    | Responsibility                                                                |
| ----------------------------------------- | ----------------------------------------------------------------------------- |
| `config/env.ts`                           | Validated environment (zod); refuses to start with weak/missing secrets       |
| `db/`                                     | Prisma 7 client with the `pg` driver adapter                                  |
| `domain/labels.ts`                        | Code ↔ frontend-label mapping (keeps the existing UI working)                 |
| `domain/lifecycle.ts`                     | Server-controlled state machine (403 wrong role, 409 wrong stage)             |
| `modules/auth`                            | Registration (citizen only), login, rotating refresh sessions, logout         |
| `modules/access`                          | Resource-level authorization (pure policy + Prisma scoping)                   |
| `modules/complaints`                      | Submission pipeline, listing/search, detail, timeline, PostGIS repository     |
| `modules/triage`                          | Interprets AI adapter outcomes into persisted, labelled triage results        |
| `modules/priority`                        | Explainable deterministic priority engine + versioned policy schema           |
| `modules/routing`                         | Configurable category/ward → department rules                                 |
| `modules/sla`                             | SLA policy, deadline and remaining-time calculation                           |
| `modules/policies`                        | Loads the active priority/SLA policy (municipality → global → built-in)       |
| `modules/workflow`                        | Human-in-the-loop operations (confirm/override, assign, verify, dispute…)     |
| `modules/work-orders`                     | Field-worker accept/start/progress/evidence                                   |
| `modules/media`                           | Signature checks, EXIF stripping, checksums, signed URLs, authorised download |
| `modules/audit`                           | Append-only complaint events and their citizen/staff/frontend views           |
| `modules/notifications`                   | Persistent in-app notifications                                               |
| `modules/gis`, `modules/analytics`        | GeoJSON, DBSCAN hotspots, DB-derived metrics, evaluation export               |
| `modules/admin`, `modules/reference`      | Provisioning, departments, wards, policies, rules; public taxonomy            |
| `integrations/ai`, `integrations/storage` | Replaceable adapters (test seams via `setAiProvider` / `setStorage`)          |

The brief's suggested separate folders for `municipalities`, `departments`, `wards`, `assignments`, `verification` were merged into `admin`, `workflow` and `work-orders` because they share transactions and validation; empty placeholder modules were deliberately not created.

## Complaint submission sequence

```mermaid
sequenceDiagram
  participant C as Citizen app
  participant API as POST /complaints
  participant AI as AI adapter
  participant ST as Storage
  participant DB as PostgreSQL/PostGIS
  C->>API: multipart (description, lat/lng, flags, photos)
  API->>API: zod validation (.strict) · magic-number check · sharp re-encode (EXIF stripped)
  API->>AI: infer(description, approved image) [timeout + bounded retry]
  AI-->>API: success | fixture | disabled | failure
  API->>ST: write files (generated keys)
  API->>DB: BEGIN
  DB-->>API: municipality via ST_DWithin(service radius) · ward
  DB-->>API: open same-category complaints within 100 m (ST_DWithin, metres)
  API->>API: priority engine (policy vN) · routing rules · SLA deadline
  API->>DB: complaint · media · triage result · assessment · duplicate candidates · events · notifications
  API->>DB: COMMIT (on failure: rollback + delete stored files)
  API-->>C: 201 ComplaintDetail
```

## Complaint lifecycle

```mermaid
stateDiagram-v2
  [*] --> SUBMITTED: citizen submits
  SUBMITTED --> AI_ANALYZED: SYSTEM (real model result only)
  SUBMITTED --> AUTHORITY_VERIFIED: authority confirm/override
  AI_ANALYZED --> AUTHORITY_VERIFIED: authority confirm/override
  SUBMITTED --> REJECTED: authority (reason)
  AI_ANALYZED --> REJECTED
  AUTHORITY_VERIFIED --> REJECTED
  AUTHORITY_VERIFIED --> ASSIGNED_TO_FIELD: authority assigns eligible worker
  ASSIGNED_TO_FIELD --> IN_PROGRESS: assigned worker starts (after accepting)
  IN_PROGRESS --> VERIFICATION_UPLOADED: worker submits after-photo
  VERIFICATION_UPLOADED --> RESOLVED: authority approves (needs evidence)
  VERIFICATION_UPLOADED --> IN_PROGRESS: authority rejects (rework)
  RESOLVED --> CLOSED: citizen confirms / authority closes
  RESOLVED --> REOPENED: citizen disputes / authority reopens
  CLOSED --> REOPENED: authority reopens
  REOPENED --> ASSIGNED_TO_FIELD: authority reassigns
  REJECTED --> [*]
  CLOSED --> [*]
```

Every transition runs in a transaction with an optimistic `WHERE stage = <expected>` guard and appends a `ComplaintEvent`.

## Authentication flow

```mermaid
sequenceDiagram
  participant FE as Frontend
  participant API
  participant DB
  FE->>API: POST /auth/login {email,password}
  API->>DB: user lookup · bcrypt compare · status ACTIVE?
  API->>DB: RefreshSession(familyId, HMAC hash of token)
  API-->>FE: accessToken (JWT HS256, 15 min) + refreshToken (opaque, 7 d)
  FE->>API: Authorization: Bearer accessToken
  API->>DB: re-check user status & role on every request
  FE->>API: POST /auth/refresh {refreshToken}
  API->>DB: find by hash → revoke (ROTATED) → issue new in same family
  Note over API,DB: Presenting an already-rotated token revokes the whole family (REUSE_DETECTED)
  FE->>API: POST /auth/logout {refreshToken | allSessions}
```

## AI inference flow

```mermaid
flowchart TD
  A[Complaint submitted] --> B{AI_PROVIDER}
  B -->|disabled| D[status SKIPPED_DISABLED<br/>no prediction<br/>review: AI_DISABLED_MANUAL_REVIEW]
  B -->|fixture| F[status FIXTURE · isFixture=true<br/>keyword category, NO confidence<br/>review: FIXTURE_NOT_A_MODEL]
  B -->|http| H[POST AI_SERVICE_URL/v1/classify<br/>timeout · retry 429/502/503/504]
  H -->|valid JSON per contract| S[status SUCCEEDED<br/>model name+version, confidences]
  H -->|timeout / error / invalid| X[status FAILED<br/>review: AI_UNAVAILABLE_MANUAL_REVIEW]
  S --> R{low confidence? text≠image? UNKNOWN?}
  R -->|yes| RV[review reasons recorded]
  S --> AN[stage → AI_ANALYZED]
  D & F & X --> SUB[stage stays SUBMITTED]
  AN & SUB & RV --> Q[Authority triage queue<br/>confirm or override with reason]
```
