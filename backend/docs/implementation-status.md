# Implementation status

Status keys: **✅ Implemented and verified** · **🟡 Implemented, awaiting local PostgreSQL/PostGIS** · **🟠 Partially implemented** · **⬜ Deferred**.

## Verification performed locally (macOS, Node.js v24.11.1, npm 11.6.2, 2 Dec 2026)

| Check                                | Result                                                           | Notes                                                                                                                                                                                                                                       |
| ------------------------------------ | ---------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `npm ci` + `prisma generate`         | ✅ PASS                                                          | Installed cleanly on Node.js v24.11.1 (`.nvmrc` = `24`)                                                                                                                                                                                     |
| `npm run typecheck` (`tsc --noEmit`) | ✅ PASS                                                          | 0 errors                                                                                                                                                                                                                                    |
| `npm run lint` (`eslint .`)          | ✅ PASS                                                          | 0 problems                                                                                                                                                                                                                                  |
| `npm run format:check`               | ✅ PASS                                                          | All files Prettier-formatted                                                                                                                                                                                                                |
| `npm run build`                      | ✅ PASS                                                          | Compiled to `dist/`                                                                                                                                                                                                                         |
| `npm run test:unit`                  | ✅ PASS (60 / 60)                                                | 6 files (`validation-media`, `ai-adapter`, `lifecycle-access`, `priority.engine`, `routing-sla`, `frontend-compat`)                                                                                                                         |
| Live HTTP server + Swagger in Chrome | ✅ PASS                                                          | `GET /` (200), `/api/v1/health` (200), `/api/v1/ready` (503, DB unavailable), `/api/v1/openapi.json` (200, 62 paths), `/api/docs/` rendered (`71` ops in Chrome on `localhost`/`127.0.0.1`/`0.0.0.0`), unauth routes `401`, clean `SIGTERM` |
| `npm audit --json`                   | ⚠️ 6 advisories (3 high CLI/config, 2 critical + 1 moderate dev) | `effect` (`<=3.22.0`) via `prisma` / `@prisma/config` CLI/config (3 high); dev-only `vitest`/`tinypool`/`@vitest/mocker` (2 critical, 1 moderate); 0 production runtime deps affected (`docs/security.md`)                                  |
| PostgreSQL 16 + PostGIS 3.4          | ❌ BLOCKED                                                       | Neither Docker/Docker Desktop nor PostgreSQL (`psql`) is installed on this host (Homebrew `libpq` formula only)                                                                                                                             |
| `prisma migrate deploy` / `db:seed`  | ⏸️ NOT EXECUTED (BLOCKED)                                        | Blocked on PostgreSQL + PostGIS availability                                                                                                                                                                                                |
| `npm run test:integration`           | ⏸️ NOT EXECUTED (32 skipped; 2 suite `beforeAll` hook errors)    | Blocked on `TEST_DATABASE_URL` (PostGIS); `describe.skipIf(!hasDb)` skips 32 tests (29 + 3), while Vitest 3 `beforeAll` hooks fail connecting to unused `localhost:5432`                                                                    |
| `scripts/demo-flow.mjs`              | ⏸️ NOT EXECUTED (BLOCKED)                                        | Requires live PostgreSQL + PostGIS + seeded database                                                                                                                                                                                        |
| `docker build`, `docker compose`, CI | ⏸️ NOT EXECUTED                                                  | No Docker runtime on host                                                                                                                                                                                                                   |
| Port `8000` bind check               | ⚠️ OCCUPIED                                                      | Existing unrelated `Python` process bound on `localhost:8000`; `.env` supports `PORT=8000`                                                                                                                                                  |

## Features

| Feature                                                                        | Status | Notes                                                                           |
| ------------------------------------------------------------------------------ | ------ | ------------------------------------------------------------------------------- |
| Citizen registration / login / logout / me                                     | ✅     | Unit + code verified; DB paths require Postgres                                 |
| Rotating refresh tokens + reuse detection                                      | ✅     | JSON-body transport                                                             |
| Cookie-based refresh transport                                                 | ⬜     | Documented option                                                               |
| Role-based + resource-level authorization                                      | ✅     | Cross-citizen, cross-role, jurisdiction, and worker coverage policy unit-tested |
| Frontend compatibility routes (`PATCH /triage`, `POST /dispatch`, `imageUrls`) | ✅     | Unit-tested (8 tests) + OpenAPI-documented; integration tests added             |
| 7 preferred languages (`Malayalam`, `Tamil`, `Marathi`, …)                     | 🟡     | Prisma migration `20261202000100_add_preferred_languages` awaiting PostgreSQL   |
| DB-derived `duplicateCount` on complaints                                      | 🟡     | Single aggregated `_count` (zero N+1); unit-tested; integration test ready      |
| Authority worker discovery (`GET /authority/workers`) & profile metrics        | 🟡     | Jurisdiction-scoped minimal worker DTO + role-tailored `/users/me/metrics`      |
| Monorepo CI workflow template ([`docs/ci-monorepo.yml`](ci-monorepo.yml))      | ✅     | Ready to copy to `.github/workflows/backend-ci.yml` once `backend/` lands       |
| Account status checks, suspension revokes sessions                             | 🟡     | Requires DB integration run                                                     |
| Admin provisioning, user status, policy/routing admin                          | 🟡     | Implemented; requires DB integration run                                        |
| Complaint creation (JSON + multipart, photos, audio)                           | 🟡     | Validation/EXIF stripping unit-tested (11 tests); DB path requires Postgres     |
| Geolocation validation, municipality matching (PostGIS)                        | 🟡     | SQL uses bound `Prisma.sql`; requires PostGIS                                   |
| Ward matching                                                                  | 🟠     | By name, else nearest ward centre ≤ 3 km; no ward polygons                      |
| Duplicate candidates (100 m geodesic) + human review                           | 🟡     | Requires PostGIS                                                                |
| AI adapter: disabled / fixture / http, timeouts, retries, validation           | ✅     | 9 unit tests passing; HTTP path stub-tested                                     |
| Explainable priority engine & department routing & SLA                         | ✅     | 20 unit tests passing                                                           |
| Lifecycle state machine (409/403)                                              | ✅     | 10 unit tests passing                                                           |
| Media: signature check, EXIF strip, checksum, signed URLs                      | ✅     | Unit-tested                                                                     |
| Hosted storage (Cloudinary / Supabase)                                         | ⬜     | Adapter interface exists                                                        |
| Append-only audit trail (DB trigger) + timeline                                | 🟡     | Trigger in migration 2; requires Postgres                                       |
| Notifications (in-app), unread count, mark read                                | 🟡     | Requires Postgres                                                               |
| Email / SMS / WhatsApp delivery                                                | ⬜     | Preference stored only                                                          |
| GeoJSON + DBSCAN hotspots (raw counts)                                         | 🟡     | Requires PostGIS                                                                |
| Normalised / bias-corrected spatial metrics                                    | ⬜     | No denominators available                                                       |
| OpenAPI 3.1 + Swagger UI                                                       | ✅     | Verified live on `/api/v1/openapi.json` & `/api/docs`                           |
| Repair verification via computer vision / forecasting / async queue / MFA      | ⬜     | Intentionally deferred                                                          |

## Next local steps once PostgreSQL + PostGIS (or Docker Desktop) is installed

> Apple Silicon note: `postgis/postgis:16-3.4` only publishes `linux/amd64` (`docker-compose.yml` sets `platform: linux/amd64`). On an 8 GB Apple Silicon Mac, native Homebrew `postgresql@16` + `postgis` or multi-arch `imresamu/postgis:16-3.4` avoids x86_64 emulation overhead.

```bash
docker compose up -d db
npm run db:deploy
npx prisma migrate diff --from-migrations prisma/migrations --to-schema prisma/schema.prisma --script
npm run db:seed
npm run test:unit
TEST_DATABASE_URL=postgresql://citypulse:citypulse_dev_password@localhost:5432/citypulse_test npm run test:integration
```
