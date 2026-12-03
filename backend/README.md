# CityPulse AI — Backend

**CityPulse AI: Intelligent Urban Civic Issue Detection, Prioritization and Response Platform**
Final-year B.Tech CSE capstone, Lovely Professional University. Backend service (modular monolith).

Frontend repository: https://github.com/abimad123/citypulse-civic-intelligence

## Problem

Civic issues (potholes, garbage, broken streetlights, water leaks, drainage) arrive through fragmented channels with inconsistent descriptions, categories, locations and evidence. This makes it hard to identify urgent cases, route them to the right department and give citizens status visibility. The research motivation is described in the team's structured review, _AI-Assisted Civic Complaint Management in Smart Cities_; its scale and the achievable improvement still need to be established with evidence.

## Backend objectives

A working, secure API that lets citizens report geotagged issues, records AI or manual triage, produces a **transparent priority recommendation** and **configurable department routing**, keeps **humans in the loop** for every consequential decision, supports field-worker repair and verification, and provides **PostGIS** geospatial and operational analytics — while recording the data needed for honest evaluation later.

## Implemented features (summary)

- Citizen registration (citizen-only), JWT access tokens, **rotating refresh tokens with reuse detection**, logout, account suspension.
- Roles CITIZEN / AUTHORITY / WORKER / ADMIN with **resource-level authorization** (reporter, assigned worker, municipality/department/ward jurisdiction).
- Complaint submission (JSON or multipart: photos, audio), ticket numbers, search/filter/pagination, timeline, media with **EXIF stripping** and **signed URLs**.
- **AI adapter** (`disabled` / labelled `fixture` / external `http`) with timeouts, bounded retries, strict response validation, model-version tracking and review flags. No model is included; no confidences are invented.
- **Explainable priority engine** (versioned policy, factors + rationale, safety floors, capped corroboration).
- **Routing rules**, **SLA policies**, server-controlled **lifecycle state machine** (8 frontend stages + Rejected/Reopened).
- Authority triage queue, confirm/override (mandatory reason), assignment, verification review; worker accept/start/progress/evidence; citizen confirm/dispute.
- **Append-only audit trail** (DB trigger), in-app notifications, idempotency keys.
- **PostGIS**: service-area matching, 100 m duplicate _candidates_, GeoJSON with bbox/radius filters, DBSCAN hotspots on raw counts.
- Dashboard and analytics computed from the database; anonymised evaluation export.
- OpenAPI 3.1 + Swagger UI, Postman collection, Docker, Compose, GitHub Actions CI.

See **[docs/implementation-status.md](docs/implementation-status.md)** for exactly what was tested, what was not executed, and what is deferred.

## Architecture

```mermaid
flowchart LR
  FE[React frontend] -->|Bearer JWT · JSON/multipart| API[Express 5 API<br/>modular monolith]
  API --> DB[(PostgreSQL + PostGIS)]
  API --> ST[(Storage adapter)]
  API -->|optional| AI[[AI inference service]]
```

Details: [docs/architecture.md](docs/architecture.md) · database: [docs/database-design.md](docs/database-design.md).

## Technology stack

| Concern           | Choice (pinned in `package.json`)                                                                                        |
| ----------------- | ------------------------------------------------------------------------------------------------------------------------ |
| Runtime           | Node.js ≥ 20.19 (target 24), ESM, TypeScript 5.9 strict                                                                  |
| HTTP              | Express 5, helmet, cors, express-rate-limit, multer 2, swagger-ui-express                                                |
| Data              | PostgreSQL 16 + PostGIS 3.4, **Prisma ORM 7.10.1** (`prisma-client` generator, `@prisma/adapter-pg`, `prisma.config.ts`) |
| Validation / auth | zod 3, jsonwebtoken, bcryptjs                                                                                            |
| Media             | sharp (decode, re-encode, strip metadata)                                                                                |
| Logging           | pino / pino-http (redaction, request ids)                                                                                |
| Quality           | Vitest, Supertest, ESLint 9 (typescript-eslint), Prettier                                                                |

## Folder structure

```text
citypulse-backend/
├── src/
│   ├── app.ts · server.ts
│   ├── config/env.ts
│   ├── db/                     Prisma client (pg adapter)
│   ├── domain/                 labels (frontend mapping), lifecycle state machine
│   ├── integrations/ai|storage replaceable adapters
│   ├── middlewares/            auth, validation, idempotency, errors, rate limits
│   ├── modules/                access, admin, analytics, audit, auth, authority, complaints,
│   │                           gis, health, media, notifications, policies, priority,
│   │                           reference, routing, sla, triage, users, work-orders, workflow
│   ├── openapi/spec.ts
│   ├── routes/index.ts
│   └── generated/prisma/       (generated on install; git-ignored)
├── prisma/  schema.prisma · migrations/ · seed.ts
├── tests/   unit/ · integration/ · setup-env.ts
├── docs/    architecture, database-design, api-contract, frontend-integration (+ frontend-types.ts),
│            ai-integration, priority-engine, security, research-evaluation, deployment, implementation-status
├── postman/ collection + local environment
├── scripts/ demo-flow.mjs · generate-secrets.mjs · apply-sql-migrations.ts
├── docker/  entrypoint.sh · init-test-db.sql
├── .github/workflows/ci.yml · .vscode/
├── Dockerfile · docker-compose.yml · .env.example · LICENSING.md
```

## Installation & local setup (macOS / Antigravity / VS Code)

```bash
# 1. dependencies (also runs `prisma generate`)
npm install

# 2. environment
cp .env.example .env
npm run secrets:generate        # paste the three secrets into .env
#    set SEED_DEMO_PASSWORD (≥8 chars, letter + digit) for demo accounts
#    match DATABASE_URL / TEST_DATABASE_URL to docker-compose credentials (default shown in .env.example)

# 3. database (PostGIS in Docker; creates citypulse and citypulse_test)
docker compose up -d db
npm run db:deploy               # apply migrations
npm run db:seed                 # fictional demo data (refuses in production)

# 4. run
npm run dev                     # http://localhost:4000 (or set PORT=8000 in .env for frontend default VITE_API_URL)
                                # Swagger UI: /api/docs
```

Antigravity/VS Code: open the folder, install the recommended extensions (`.vscode/extensions.json`), and use the **"API: dev server (tsx)"** launch configuration.

### Environment variables

| Variable                                                                                                                                                                   | Purpose                                  |
| -------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------- |
| `NODE_ENV`, `PORT`, `API_VERSION`, `LOG_LEVEL`, `TRUST_PROXY`, `BODY_LIMIT`                                                                                                | runtime                                  |
| `DATABASE_URL`, `DIRECT_DATABASE_URL`, `TEST_DATABASE_URL`                                                                                                                 | databases (test URL must contain "test") |
| `CORS_ORIGIN`                                                                                                                                                              | comma-separated allowed origins          |
| `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET`, `JWT_ACCESS_EXPIRES_IN`, `JWT_REFRESH_EXPIRES_IN`, `BCRYPT_ROUNDS`                                                              | auth                                     |
| `STORAGE_PROVIDER`, `LOCAL_UPLOAD_DIR`, `MEDIA_URL_SECRET`, `MEDIA_URL_TTL_SECONDS`, `MAX_IMAGE_BYTES`, `MAX_AUDIO_BYTES`, `MAX_FILES_PER_REQUEST`, `STRIP_IMAGE_METADATA` | media                                    |
| `CLOUDINARY_*`                                                                                                                                                             | reserved for the deferred adapter        |
| `AI_PROVIDER`, `AI_SERVICE_URL`, `AI_SERVICE_API_KEY`, `AI_REQUEST_TIMEOUT_MS`, `AI_MAX_RETRIES`, `AI_LOW_CONFIDENCE_THRESHOLD`                                            | AI adapter                               |
| `DUPLICATE_RADIUS_METRES`, `DUPLICATE_WINDOW_DAYS`                                                                                                                         | duplicate candidates                     |
| `SEED_DEMO_PASSWORD`                                                                                                                                                       | development seed only                    |

## npm scripts

| Script                                                        | Does                                                              |
| ------------------------------------------------------------- | ----------------------------------------------------------------- |
| `dev` / `build` / `start`                                     | tsx watch / compile to `dist` / run compiled server               |
| `typecheck` / `lint` / `lint:fix` / `format` / `format:check` | quality                                                           |
| `test` / `test:unit` / `test:integration` / `test:watch`      | Vitest (integration needs `TEST_DATABASE_URL`)                    |
| `db:generate`                                                 | `prisma generate`                                                 |
| `db:migrate`                                                  | `prisma migrate dev` (create migrations during development)       |
| `db:deploy`                                                   | `prisma migrate deploy` (apply migrations)                        |
| `db:migrate:sql`                                              | fallback SQL runner (when the Prisma engine cannot be downloaded) |
| `db:seed` / `db:reset` / `db:studio`                          | seed / reset (destructive) / Prisma Studio                        |
| `secrets:generate`                                            | print random secrets                                              |

## Testing

```bash
npm run test:unit                                   # no database needed
npm run test:integration                            # uses TEST_DATABASE_URL (PostGIS) — destructive on that DB
```

Integration tests truncate the test database and cover: registration, login, refresh rotation and reuse, logout, invalid credentials, cross-citizen and cross-role rejection, jurisdiction limits, mass-assignment rejection, multipart submission with EXIF stripping, idempotency, signed media, PostGIS distances, outside-service-area handling, override with reason, invalid transitions (409), worker eligibility, accept/start/progress/evidence, worker-cannot-approve, dispute → reopen → rework → close, audit trail immutability, GeoJSON/hotspots, dashboard numbers, notifications, admin provisioning and suspension, and the HTTP AI adapter (stubbed).

## Demo workflow

Seeded fictional accounts (password = your `SEED_DEMO_PASSWORD`):

| Role                                       | Email                                           | Badge      |
| ------------------------------------------ | ----------------------------------------------- | ---------- |
| Citizen                                    | `arjun.sharma@example.com`                      | CIT-1042   |
| Citizen                                    | `meera.kaur@example.com`                        | CIT-2087   |
| Authority (all departments)                | `commissioner@citypulse-demo.example.com`       | MC-OFF-08  |
| Authority (sanitation only)                | `sanitation.officer@citypulse-demo.example.com` | MC-OFF-12  |
| Worker (roads; Model Town & Sarabha Nagar) | `rajesh.crew4@citypulse-demo.example.com`       | CREW-RD-04 |
| Worker (sanitation)                        | `gurpreet.crew2@citypulse-demo.example.com`     | CREW-SN-02 |
| Admin                                      | `admin@citypulse-demo.example.com`              | ADM-01     |

The seed creates a demonstration municipality ("Ludhiana Municipal Corporation (demo)") — **fictional data, not official municipal records** — with 6 wards, 5 departments, routing rules, policies, and 5 complaints driven through the real services.

Run the full 20-step scenario against a running server:

```bash
npm run dev            # in one terminal
node scripts/demo-flow.mjs
```

Or import `postman/CityPulse.postman_collection.json` + `postman/CityPulse.local.postman_environment.json` and run the folders in order.

## API documentation

Swagger UI at `/api/docs`, JSON at `/api/v1/openapi.json`, summary in [docs/api-contract.md](docs/api-contract.md).

## AI integration

The AI/ML teammate implements `POST /v1/classify` per [docs/ai-integration.md](docs/ai-integration.md). Until then the backend runs in `disabled` (manual review) mode; `fixture` mode is clearly labelled and never presented as a model.

## Frontend integration

[docs/frontend-integration.md](docs/frontend-integration.md) — API client, auth/session handling, field mappings, multipart example, discrepancies found in the current frontend, and a suggested PR sequence. Types: [docs/frontend-types.ts](docs/frontend-types.ts).

## Deployment & team integration

[docs/deployment.md](docs/deployment.md) (Docker, Supabase + Render/Railway example, checklist). Nothing deploys automatically.

When integrating this backend into the team monorepo (`citypulse-civic-intelligence/backend/` on branch `feat/backend-api`), copy only tracked source/config files and **exclude** `.git/`, `.env`, `.env.*` (keep `.env.example`), `node_modules/`, `uploads/`, `dist/`, `src/generated/`, `coverage/`, and `.DS_Store`:

```bash
rsync -av --delete \
  --exclude='.git' --exclude='.env' --exclude='.env.*' --include='.env.example' \
  --exclude='node_modules' --exclude='uploads' --exclude='uploads-test' \
  --exclude='dist' --exclude='src/generated' --exclude='coverage' --exclude='.DS_Store' \
  ./ ../citypulse-civic-intelligence/backend/
```

## Research limitations

- No AI model, dataset or evaluation result exists yet; no accuracy, macro-F1, priority-validity or operational-improvement claims are made.
- Priority weights, thresholds and SLA hours are **unvalidated development defaults**.
- Hotspots and ward statistics are **raw reported counts**, not failure rates; no bias correction is applied.
- Human approvals are not independent ground truth ([docs/research-evaluation.md](docs/research-evaluation.md)).
- No claim of patentability or novelty is made.

## Contributor responsibilities

| Area                               | Owner              |
| ---------------------------------- | ------------------ |
| Backend (this repository)          | Backend developer  |
| React frontend                     | Frontend developer |
| Dataset, models, inference service | AI/ML developer    |

## Licence

Not yet chosen — see [LICENSING.md](LICENSING.md).
