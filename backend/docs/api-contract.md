# API contract

Base path: `/api/v1`. The machine-readable contract is served at `GET /api/v1/openapi.json` and browsable at `GET /api/docs` (Swagger UI). Only implemented endpoints are documented there.

## Conventions

| Topic            | Convention                                                                                                              |
| ---------------- | ----------------------------------------------------------------------------------------------------------------------- |
| Auth             | `Authorization: Bearer <accessToken>` (JWT HS256, 15 min default)                                                       |
| Success          | `{ "success": true, "data": …, "meta"?: { page, pageSize, total, totalPages } }`                                        |
| Error            | `{ "success": false, "error": { "code", "message", "details"?, "requestId" } }`                                         |
| Validation       | zod, unknown fields rejected (`.strict()`) → 400 `VALIDATION_ERROR` with `details[{path,message}]`                      |
| Enums            | Accept codes (`P1_CRITICAL`) **or** frontend labels (`P1 Critical`); responses return both (`priority`, `priorityCode`) |
| Pagination       | `page` (≥1), `pageSize` (≤100)                                                                                          |
| Idempotency      | Optional `Idempotency-Key` header (8–100 chars) on state-changing calls; replay sets `Idempotent-Replayed: true`        |
| Request id       | `X-Request-Id` echoed/generated on every response                                                                       |
| Multipart fields | `photos` (≤5 images), `audio` (1), `evidence` (worker after-photos)                                                     |

## Status codes

| Code      | Meaning                                                                                                                    |
| --------- | -------------------------------------------------------------------------------------------------------------------------- |
| 200/201   | Success / created                                                                                                          |
| 400       | Validation error, malformed JSON                                                                                           |
| 401       | Missing/invalid/expired token, bad credentials, refresh reuse                                                              |
| 403       | Role not allowed, inactive account, jurisdiction manage-check failure                                                      |
| 404       | Not found **or not visible to the caller** (avoids leaking other users' records)                                           |
| 409       | `INVALID_TRANSITION` (lifecycle), concurrent modification, duplicate unique value, idempotency in progress                 |
| 413 / 415 | File too large / file content not an allowed type                                                                          |
| 422       | Business rule (e.g. worker outside jurisdiction, approval without after-photo, idempotency key reused with different body) |
| 429       | Rate limited (login/register/refresh: 20 per 15 min per IP)                                                                |

## Endpoints

### Health & reference (public)

| Method | Path                  | Notes                                                                                    |
| ------ | --------------------- | ---------------------------------------------------------------------------------------- |
| GET    | `/` (no prefix)       | Service info                                                                             |
| GET    | `/health`             | Liveness                                                                                 |
| GET    | `/ready`              | DB + PostGIS check; 503 when not ready                                                   |
| GET    | `/reference/taxonomy` | Categories, priorities, stages, lifecycle rules, municipalities with wards & departments |

### Auth

| Method | Path             | Role                                            |
| ------ | ---------------- | ----------------------------------------------- |
| POST   | `/auth/register` | public — always creates CITIZEN                 |
| POST   | `/auth/login`    | public                                          |
| POST   | `/auth/refresh`  | public (body `refreshToken`)                    |
| POST   | `/auth/logout`   | any (body `refreshToken` or `allSessions:true`) |
| GET    | `/auth/me`       | any                                             |

### Users

`GET /users/me`, `PATCH /users/me` (name, phone), `PATCH /users/me/preferences`, `GET /users/me/metrics` — any authenticated user.

### Complaints

| Method | Path                                                       | Role             | Notes                                                                                                                         |
| ------ | ---------------------------------------------------------- | ---------------- | ----------------------------------------------------------------------------------------------------------------------------- |
| POST   | `/complaints`                                              | CITIZEN          | JSON or multipart                                                                                                             |
| GET    | `/complaints`                                              | any              | scoped; filters `stage, statusGroup, category, priority, departmentId, wardId, ward, needsReview, overdue, q, from, to, sort` |
| GET    | `/complaints/duplicate-candidates`                         | any              | `lat,lng,category?,radiusMetres?` — minimal, non-identifying fields                                                           |
| GET    | `/complaints/:id`                                          | scoped           | detail incl. triage, priority factors, routing, media (signed URLs), work orders, `availableActions`                          |
| GET    | `/complaints/:id/timeline`                                 | scoped           | citizen-safe                                                                                                                  |
| GET    | `/complaints/:id/audit-events`                             | AUTHORITY, ADMIN | full audit                                                                                                                    |
| POST   | `/complaints/:id/media`                                    | reporter         | more photos/audio                                                                                                             |
| PATCH  | `/complaints/:id/triage`                                   | AUTHORITY, ADMIN | frontend-compatible HITL review (`confirm`/`override`; client officer fields ignored)                                         |
| POST   | `/complaints/:id/triage/confirm`                           | AUTHORITY, ADMIN | `{note?}`                                                                                                                     |
| POST   | `/complaints/:id/triage/override`                          | AUTHORITY, ADMIN | `{category?, priority?, departmentId?, reason}`                                                                               |
| POST   | `/complaints/:id/department`                               | AUTHORITY, ADMIN | `{departmentId, reason}`                                                                                                      |
| POST   | `/complaints/:id/dispatch`                                 | AUTHORITY, ADMIN | frontend-compatible crew dispatch (`crewId` badgeId or UUID; client officer fields ignored)                                   |
| POST   | `/complaints/:id/assign`                                   | AUTHORITY, ADMIN | `{workerId, instructions?, dueAt?}`                                                                                           |
| POST   | `/complaints/:id/transitions`                              | AUTHORITY, ADMIN | `{action: REJECT_COMPLAINT                                                                                                    | REOPEN              | CLOSE, reason}` |
| POST   | `/complaints/:id/verification-review`                      | AUTHORITY, ADMIN | `{decision: APPROVE                                                                                                           | REJECT, comment?}`  |
| POST   | `/complaints/:id/duplicate-candidates/:candidateId/review` | AUTHORITY, ADMIN | `{decision, reason}`                                                                                                          |
| POST   | `/complaints/:id/resolution-review`                        | reporter         | `{decision: CONFIRM                                                                                                           | DISPUTE, comment?}` |

### Authority

`GET /authority/dashboard`, `GET /authority/triage-queue`, `GET /authority/workers` (jurisdiction-scoped active workers; optional `complaintId`, `municipalityId`, `departmentId`, `wardId`).

### Work orders

`GET /work-orders`, `GET /work-orders/:id` (WORKER own; staff in jurisdiction); `POST /work-orders/:id/accept|start` (assigned WORKER); `POST /work-orders/:id/progress` (multipart `note`, `photoKind=BEFORE|PROGRESS`, `photos`); `POST /work-orders/:id/verification` (multipart `notes`, `evidence`).

### GIS & analytics (AUTHORITY, ADMIN; jurisdiction-scoped)

`GET /geo/complaints` (GeoJSON; `bbox, lat+lng+radiusMetres, category, priority, stage, wardId, from, to, limit`), `GET /geo/hotspots` (`epsMetres, minPoints, category, stage, from, to`), `GET /analytics/wards|categories|sla`, `GET /analytics/evaluation-export?format=json|csv`.

### Notifications (any)

`GET /notifications`, `GET /notifications/unread-count`, `PATCH /notifications/read-all`, `PATCH /notifications/:id/read`.

### Media

`GET /media/:id/content?exp&sig` — signed URL (issued inside responses) or Bearer token + access check.

### Administration

Readable by AUTHORITY+ADMIN: `GET /admin/municipalities|departments|wards|workers`. ADMIN only: `GET/POST /admin/users`, `PATCH /admin/users/:id/status`, `POST/DELETE /admin/staff-assignments`, `POST /admin/municipalities`, `POST/PATCH /admin/departments`, `POST/PATCH /admin/wards`, `GET/POST /admin/routing-rules`, `GET/POST /admin/priority-policies`, `POST /admin/priority-policies/:id/activate`, `GET/POST /admin/sla-policies`, `POST /admin/sla-policies/:id/activate`.

## Differences from the master-prompt endpoint list

| Brief                                                   | Implemented                                                                                                             | Why                                               |
| ------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------- |
| `POST /complaints/:id/resolution-review` (one endpoint) | split into `verification-review` (authority) and `resolution-review` (citizen)                                          | different actors, rules and evidence requirements |
| —                                                       | `POST /complaints/:id/department`, duplicate review, `/reference/taxonomy`, `/notifications/read-all`, `/admin/workers` | needed by the workflow / frontend                 |
| Admin "management" endpoints                            | under `/admin/*`                                                                                                        | single module, one guard                          |
| `GET /` and `/api/v1/health`, `/api/v1/ready`           | as specified                                                                                                            | —                                                 |

## Example: submit and read

```bash
curl -X POST http://localhost:4000/api/v1/complaints \
  -H "Authorization: Bearer $TOKEN" -H "Idempotency-Key: 3f9c1e2a-demo" \
  -F description="Deep pothole near the market crossing" -F reportedCategory=Pothole \
  -F lat=30.9031 -F lng=75.8591 -F ward="Model Town" -F trafficBlocked=true \
  -F photos=@pothole.jpg
```

Abbreviated response (`AI_PROVIDER=disabled`):

```json
{
  "success": true,
  "data": {
    "id": "6c0c…",
    "ticketNumber": "TKT-2026-000006",
    "category": "Pothole",
    "categoryCode": "POTHOLE",
    "priority": "P2 High",
    "priorityCode": "P2_HIGH",
    "stage": "Submitted",
    "stageCode": "SUBMITTED",
    "department": "Roads & Public Works",
    "visionConfidence": null,
    "nlpConfidence": null,
    "fusionScore": null,
    "aiStatus": "SKIPPED_DISABLED",
    "reviewReasons": ["AI_DISABLED_MANUAL_REVIEW", "NO_MODEL_CLASSIFICATION", "CATEGORY_FROM_CITIZEN_ONLY"],
    "slaDueAt": "…",
    "slaHoursRemaining": 24,
    "isOverdue": false,
    "priorityRecommendation": {
      "recommendedPriority": "P2_HIGH",
      "score": 50,
      "policyVersion": "dev-default-v1",
      "factors": [
        { "key": "category", "label": "Issue category", "points": 30, "detail": "Base points for Pothole" },
        {
          "key": "trafficBlocked",
          "label": "Traffic obstruction",
          "points": 20,
          "detail": "Reporter indicated traffic is blocked"
        }
      ],
      "rationale": "Score 50 maps to P2 High under policy dev-default-v1."
    },
    "availableActions": []
  }
}
```
