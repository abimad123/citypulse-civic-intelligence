# CityPulse AI

CityPulse AI is a civic issue reporting and municipal response platform for cities across India. Residents can submit location-based reports; municipal staff can review triage and dispatch work; field crews can document repairs. The repository contains the React frontend, Express/PostgreSQL backend, and a standalone image-classification model.

## Product workflow

The application supports citizen, authority, and field-worker workspaces. Complaint routing, priority recommendations, lifecycle transitions, role/jurisdiction checks, and append-only audit events are enforced by the backend. AI recommendations are advisory and remain subject to human review.

Five current complaint categories are mapped to municipal departments:

| Category | Department |
| --- | --- |
| Pothole | Roads & Public Works |
| Garbage Accumulation | Sanitation & Solid Waste |
| Damaged Streetlight | Electrical & Street Lighting |
| Water Leakage | Water Supply & Pipelines |
| Drainage Problem | Drainage & Sewerage |

The backend lifecycle includes the frontend's eight familiar stages and also supports `Rejected` and `Reopened` states.

## Repository layout

```text
frontend/  React 19, TypeScript, Vite, Tailwind, maps and landing-page 3D scenes
backend/   Express 5, TypeScript, Prisma 7, PostgreSQL/PostGIS, JWT and media storage
ml/        EfficientNetV2-S photo classifier and local HTTP bridge
CLAUDE.md  Product taxonomy and domain guidance
```

## Requirements

- Node.js 20.19 or newer and npm
- Docker Desktop or Docker Engine with Compose
- Python 3.11 or newer only when running the ML bridge

## Local setup

### 1. Configure the backend

In PowerShell:

```powershell
cd backend
Copy-Item .env.example .env
npm install
npm run secrets:generate
```

Put three different generated values into `.env` as `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET`, and `MEDIA_URL_SECRET`. Set `SEED_DEMO_PASSWORD` to a development password of at least eight characters containing a letter and a digit.

The relevant local `.env` values are:

```dotenv
NODE_ENV=development
PORT=4000
API_VERSION=v1
DATABASE_URL=postgresql://citypulse:citypulse_dev_password@localhost:5432/citypulse
TEST_DATABASE_URL=postgresql://citypulse:citypulse_dev_password@localhost:5432/citypulse_test
CORS_ORIGIN=http://localhost:5173,http://localhost:5174,http://localhost:8080
JWT_ACCESS_SECRET=<unique generated secret, at least 32 characters>
JWT_REFRESH_SECRET=<different generated secret, at least 32 characters>
MEDIA_URL_SECRET=<different generated secret, at least 32 characters>
AI_PROVIDER=disabled
SEED_DEMO_PASSWORD=<development password>
```

The remaining settings and local defaults are documented in [`backend/.env.example`](backend/.env.example). Do not commit populated environment files or reuse these development credentials outside a local environment.

### One-command Docker startup

After filling the three secrets and `SEED_DEMO_PASSWORD` above, open a terminal in `backend/` and run:

```powershell
docker compose --env-file .env -p backend down
docker compose --env-file .env up --build -d
```

The first command stops the earlier Compose project named `backend`, if you started it before this unified setup. It preserves its database volume. On later starts, use only the second command.

This creates one Docker Desktop project named `citypulse`, with `frontend`, `backend`, `ml`, `db`, `migrate`, and `seed` grouped inside it. It builds and starts PostGIS and the ML bridge, applies database migrations, seeds demo users/data, and serves the frontend and API. Open `http://localhost:8080`; the API is at `http://localhost:4000/api/v1`, ML health is at `http://localhost:8001/health`, and Swagger is at `http://localhost:4000/api/docs`.

```powershell
docker compose ps
docker compose logs -f backend frontend ml seed
docker compose down
```

The database and uploaded files remain in Docker volumes after `down`. `docker compose down -v` deletes those volumes and all local database/media data. The ML image installs PyTorch and may take several minutes to build. Backend unit tests run without contacting ML; in Compose, inference failures leave reports in the backend's human-review flow.

### 2. Start PostgreSQL/PostGIS and seed demo records

From `backend/`:

```powershell
docker compose up -d db
npm run db:deploy
npm run db:seed
```

The seed creates fictional Ludhiana demo wards, departments, policies, complaints, and role accounts. All seeded users use the `SEED_DEMO_PASSWORD` value. Demo sign-in emails:

| Role | Email | Badge |
| --- | --- | --- |
| Citizen — Arjun Sharma | `arjun.sharma@example.com` | `CIT-1042` |
| Authority — Harpreet Singh | `commissioner@citypulse-demo.example.com` | `MC-OFF-08` |
| Field worker — Rajesh Kumar | `rajesh.crew4@citypulse-demo.example.com` | `CREW-RD-04` |

Other seeded demo users are defined in [`backend/prisma/seed.ts`](backend/prisma/seed.ts). Seeded locations are demonstration fixtures, not official municipal records or a national municipal directory.

### 3. Run the backend

In a backend terminal:

```powershell
cd backend
npm run dev
```

The API listens at `http://localhost:4000/api/v1`; Swagger UI is at `http://localhost:4000/api/docs`. For a host-run backend, `AI_PROVIDER=disabled` leaves new cases in the manual-review workflow. The full Compose stack points the API at its ML container.

### 4. Connect and run the frontend

Create `frontend/.env.local`:

```dotenv
VITE_USE_MOCK_API=false
VITE_API_BASE_URL=http://localhost:4000/api/v1
```

Then run:

```powershell
cd frontend
npm install
npm run dev
```

Use the Vite URL printed in the terminal (usually `http://localhost:5173`). Ports `5174` and `8080` are also allowed by the backend CORS defaults. Set `VITE_USE_MOCK_API=true` or omit the variable to use the local prototype data and quick demo buttons. The full Docker stack serves the frontend at `http://localhost:5173`.

### Optional: run the local photo model

Install the pinned ML dependencies and start the bridge in a third terminal:

```powershell
python -m pip install -r ml/requirements.txt
python -m ml.service
```

Set these backend environment values and restart the API:

```dotenv
AI_PROVIDER=http
AI_SERVICE_URL=http://127.0.0.1:8001
AI_SERVICE_API_KEY=
```

The bridge classifies the first uploaded image only. It does not perform NLP or before/after repair similarity. The image confidence is uncalibrated and all predictions request human review. If the Python service or model is unavailable, the backend records inference failure and preserves manual review. The classifier checkpoint is [`ml/weights/citypulse-vision.pt`](ml/weights/citypulse-vision.pt).

## Integration and API

The frontend API client is in [`frontend/src/services/api.ts`](frontend/src/services/api.ts). It supports mock/live selection, JWT bearer auth with refresh, complaint create/list, officer triage and dispatch, worker start and repair evidence, timelines, hotspot data, and ward analytics. The backend API groups are mounted under `/api/v1`: `auth`, `users`, `complaints`, `work-orders`, `authority`, `geo`, `analytics`, `notifications`, `admin`, `media`, and `reference`.

Complaint image uploads use multipart form fields named `photos` (up to five report photos) and `evidence` (repair evidence). Media is re-encoded and served through signed, expiring URLs. Authenticated endpoints enforce role and municipal jurisdiction permissions. The backend owns authoritative lifecycle and audit state.

## Checks

```powershell
cd backend
npm run typecheck
npm run lint
npm test
cd ..\frontend
npm run build
```

Backend unit tests do not require a database. Integration tests require the disposable `TEST_DATABASE_URL`; they are not safe to run against production data. The project includes both unit and integration suites in `backend/tests/`.

For a running API, check `http://localhost:4000/api/v1/health` for process liveness and `http://localhost:4000/api/v1/ready` for PostgreSQL/PostGIS readiness. Sign in through `POST /api/v1/auth/login` using a demo email above and the configured seed password, then call `GET /api/v1/auth/me` with its access token. These checks do not invoke ML. `npm run test:unit` runs the 60 backend unit tests. `npm run test:integration` runs real PostgreSQL/PostGIS workflow tests and truncates only the database named by `TEST_DATABASE_URL`; apply Prisma migrations to that test database before running them. If `TEST_DATABASE_URL` is absent, integration tests are skipped by design. The ML container also has a separate health check at `http://localhost:8001/health`.

## Further documentation

- [`backend/README.md`](backend/README.md) — backend setup and scripts
- [`backend/docs/architecture.md`](backend/docs/architecture.md) — service architecture
- [`backend/docs/frontend-integration.md`](backend/docs/frontend-integration.md) — endpoint contracts and frontend mapping
- [`backend/docs/ai-integration.md`](backend/docs/ai-integration.md) — inference contract and provider modes
- [`ml/README.md`](ml/README.md) — model inference, training, and bridge
- [`CLAUDE.md`](CLAUDE.md) — product and domain rules
