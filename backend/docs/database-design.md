# Database design

PostgreSQL 16 + PostGIS 3.4, managed with **Prisma ORM 7.10.1** (`prisma-client` generator, `@prisma/adapter-pg` driver adapter, datasource URL in `prisma.config.ts`). All primary keys are UUIDs. Timestamps are `TIMESTAMP(3)` (UTC).

## Design principles

1. **Recommendations are never overwritten by decisions.** `AiTriageResult` (per inference attempt), `PriorityAssessment` (per assessment, with policy version and input snapshot) and `Complaint.recommendedDepartmentId` + `routingRationale` keep the original suggestions. Human decisions live in `Complaint.category / priority / departmentId` plus `triageReviewState`, `triageReviewedById`, `triageReviewedAt`, and the `TRIAGE_CONFIRMED / TRIAGE_OVERRIDDEN` events (with before/after changes).
2. **Nothing time-varying is stored.** Only `slaDueAt` is stored; `slaHoursRemaining` / `isOverdue` are computed at read time.
3. **Policies are versioned rows.** `PriorityPolicy` and `SlaPolicy` have unique `version`s; at most one active per municipality (or global). Assessments reference the policy row and copy the version string.
4. **Audit is append-only.** A trigger blocks `UPDATE`/`DELETE` on `ComplaintEvent`.
5. **Transactions** wrap every lifecycle transition together with its events and notifications.

## Entity relationship diagram

```mermaid
erDiagram
  User ||--o| UserPreference : has
  User ||--o{ RefreshSession : has
  User ||--o{ StaffAssignment : "jurisdiction"
  Municipality ||--o{ Ward : contains
  Municipality ||--o{ Department : contains
  Municipality ||--o{ RoutingRule : configures
  Municipality ||--o{ PriorityPolicy : "optional scope"
  Municipality ||--o{ SlaPolicy : "optional scope"
  StaffAssignment }o--|| Municipality : in
  StaffAssignment }o--o| Department : "null = all"
  StaffAssignment }o--o| Ward : "null = all"
  RoutingRule }o--|| Department : "routes to"
  RoutingRule }o--o| Ward : "ward-specific"
  User ||--o{ Complaint : reports
  Complaint }o--o| Municipality : "PostGIS match"
  Complaint }o--o| Ward : in
  Complaint }o--o| Department : "final"
  Complaint }o--o| Department : "recommended"
  Complaint }o--o| SlaPolicy : "deadline from"
  Complaint ||--o{ ComplaintMedia : evidence
  Complaint ||--o{ AiTriageResult : "inference attempts"
  Complaint ||--o{ PriorityAssessment : "recommendations"
  PriorityAssessment }o--o| PriorityPolicy : "policy version"
  Complaint ||--o{ DuplicateCandidate : "source"
  DuplicateCandidate }o--|| Complaint : "candidate"
  Complaint ||--o{ WorkOrder : "field work"
  WorkOrder }o--|| User : "worker"
  WorkOrder ||--o{ ComplaintMedia : "before/progress/after"
  Complaint ||--o{ ComplaintEvent : "append-only audit"
  Complaint ||--o{ ResolutionReview : "authority + citizen"
  User ||--o{ Notification : receives
  User ||--o{ IdempotencyKey : "replay cache"
```

## Entities

| Entity                         | Purpose / notable columns                                                                                                                                                                                                                                                                       |
| ------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `User`                         | `role` (CITIZEN/AUTHORITY/WORKER/ADMIN), `status` (ACTIVE/SUSPENDED/DISABLED), unique `email`, unique `badgeId`, bcrypt `passwordHash`                                                                                                                                                          |
| `RefreshSession`               | HMAC-SHA256 `tokenHash` (unique), `familyId` for reuse detection, `revokedAt` + `revokeReason`, `replacedById`                                                                                                                                                                                  |
| `UserPreference`               | Frontend `CitizenPreferences` fields + `inAppNotifications`                                                                                                                                                                                                                                     |
| `Municipality`                 | Service area as centre point + `serviceRadiusMetres` (GIST-indexed expression)                                                                                                                                                                                                                  |
| `Ward`, `Department`           | Unique per municipality by `code` (and ward `name`)                                                                                                                                                                                                                                             |
| `StaffAssignment`              | Authority/worker jurisdiction: municipality + optional department + optional ward                                                                                                                                                                                                               |
| `RoutingRule`                  | `(municipality, category, ward?) → department`, one active per key                                                                                                                                                                                                                              |
| `PriorityPolicy` / `SlaPolicy` | Versioned JSON configuration validated by zod on load                                                                                                                                                                                                                                           |
| `TicketCounter`                | Per-year counter for `TKT-YYYY-NNNNNN` ticket numbers (atomic upsert-increment)                                                                                                                                                                                                                 |
| `Complaint`                    | Ticket, reporter, text, `reportedCategory` (citizen hint) vs `category` (working/approved), `priority`, `stage`, final + recommended department, location fields, lat/lng, duration and safety flags, contact consent, SLA policy + `slaDueAt`, `submittedAt/resolvedAt/closedAt`, review flags |
| `ComplaintMedia`               | Kind (REPORT_PHOTO, REPORT_AUDIO, BEFORE_PHOTO, PROGRESS_PHOTO, AFTER_PHOTO), storage key, MIME (detected), size, SHA-256, `metadataStripped`, optional work order                                                                                                                              |
| `AiTriageResult`               | Provider, status (SUCCEEDED/FAILED/SKIPPED_DISABLED/FIXTURE), `isFixture`, model name/version, predictions + confidences, review reasons, error, raw response, duration                                                                                                                         |
| `PriorityAssessment`           | Recommended level, score, factors (JSON), rationale, policy id + version, input snapshot, review flags                                                                                                                                                                                          |
| `DuplicateCandidate`           | Source/candidate complaint, geodesic `distanceMetres`, human `status` + reviewer + reason                                                                                                                                                                                                       |
| `WorkOrder`                    | Worker, assigner, status, instructions, due date, accept/start/submit/complete timestamps                                                                                                                                                                                                       |
| `ComplaintEvent`               | Actor id + role, event type, from/to stage, reason, JSON changes, timestamp                                                                                                                                                                                                                     |
| `ResolutionReview`             | Authority APPROVED/REJECTED and citizen CONFIRMED/DISPUTED decisions (history preserved)                                                                                                                                                                                                        |
| `Notification`                 | In-app message, read state                                                                                                                                                                                                                                                                      |
| `IdempotencyKey`               | `(userId, key)` unique, request hash, stored response for replay                                                                                                                                                                                                                                |

## PostGIS

Prisma does not model PostGIS types, expression indexes, CHECK constraints or triggers, so migration `20261201000100_postgis_and_audit_guards` adds them by hand:

- `CREATE EXTENSION postgis`
- `Complaint_location_gist_idx`: GIST on `(ST_SetSRID(ST_MakePoint(longitude, latitude), 4326)::geography)`
- `Municipality_service_area_gist_idx`: same for municipality centres
- `CHECK` constraints for latitude/longitude ranges
- `complaint_event_append_only` trigger

All spatial SQL lives in `src/modules/complaints/geo.repository.ts` and uses `Prisma.sql` tagged templates (bound parameters). Distances use `geography` → metres on the WGS84 spheroid. DBSCAN clustering transforms to EPSG:3857 and scales `eps` by `1/cos(mean latitude)` so that it approximates ground metres.

Storing lat/lng as `DOUBLE PRECISION` with an expression index (rather than a `geography` column) keeps the Prisma model free of `Unsupported` fields while still giving indexed geodesic queries.

## Migrations

| Migration                                 | Content                                                                          |
| ----------------------------------------- | -------------------------------------------------------------------------------- |
| `20261201000000_init`                     | Enums, tables, unique indexes, indexes, foreign keys (Prisma naming conventions) |
| `20261201000100_postgis_and_audit_guards` | PostGIS extension, spatial indexes, CHECK constraints, append-only trigger       |

**Verification status:** these migrations were applied to PostgreSQL 16 + PostGIS 3.4 and exercised by the integration tests. They were applied with `npm run db:migrate:sql` (a fallback runner that records rows in `_prisma_migrations` with Prisma-compatible checksums) because the Prisma schema-engine binary could not be downloaded in the build sandbox. **On your machine, run `npx prisma migrate diff --from-migrations prisma/migrations --to-schema prisma/schema.prisma --script` once to confirm Prisma sees no drift** (expected output: an empty migration, apart from the hand-written PostGIS objects Prisma does not model). See `docs/implementation-status.md`.

## Backups and evolution

- Development: `docker compose down -v` deletes the volume; use `pg_dump -Fc citypulse > backup.dump` before experiments.
- Hosted (e.g. Supabase): enable the provider's backups; take a `pg_dump` before every `prisma migrate deploy` in production.
- Never edit an applied migration; add a new one (`npm run db:migrate` locally creates it).
- Future: ward boundary polygons (`geography(MultiPolygon)`) would replace the "nearest ward centre within 3 km" fallback.
