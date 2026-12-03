# Deployment guide

> Free tiers change frequently. Check each provider's current limits before relying on them; nothing here guarantees a service remains free. **Nothing in this project deploys automatically.**

## Requirements

- Node.js ≥ 20.19 (developed for Node 24; tested in the build sandbox on Node 22).
- PostgreSQL with the **PostGIS** extension available.
- Persistent disk for `LOCAL_UPLOAD_DIR` (hosted object storage adapters are deferred).

## Local (macOS, Apple Silicon)

```bash
cp .env.example .env          # then fill secrets: npm run secrets:generate
docker compose up -d db       # PostGIS 16-3.4 on :5432, creates citypulse + citypulse_test
npm install
npm run db:deploy             # prisma migrate deploy
npm run db:seed               # needs SEED_DEMO_PASSWORD
npm run dev                   # http://localhost:4000, docs at /api/docs
```

Without Docker: install Postgres.app (includes PostGIS) and set `DATABASE_URL`.

## Container

```bash
docker build -t citypulse-backend .
docker run --env-file .env -e RUN_MIGRATIONS=true -p 4000:4000 citypulse-backend
# or: docker compose --profile api up --build
```

The image runs as the non-root `node` user, has a `HEALTHCHECK` on `/api/v1/health`, and runs `prisma migrate deploy` first when `RUN_MIGRATIONS=true`.

## Hosted database: Supabase (example)

1. Create a project; enable PostGIS (Database → Extensions → `postgis`), or let migration 2 run `CREATE EXTENSION`.
2. `DATABASE_URL` = pooled connection string (port 6543, `?pgbouncer=true`) for the app; `DIRECT_DATABASE_URL` = direct connection (port 5432) — `prisma.config.ts` prefers it for migrations.
3. From your machine: `npm run db:deploy`. Do **not** run the demo seed against a production project.

## API host: Render or Railway (example)

- Build command: `npm ci && npm run build`; start command: `npm run db:deploy && npm start` (or use the Dockerfile).
- Environment: everything in `.env.example`; `NODE_ENV=production`, `TRUST_PROXY=1`, `CORS_ORIGIN=https://<your-frontend>.vercel.app`.
- Health check path: `/api/v1/ready`.
- Uploads: free web services often have **ephemeral disks** — uploaded media will be lost on redeploy. Attach a persistent disk if available, or implement the deferred object-storage adapter before relying on uploads.
- Free instances may sleep; the first request after idle can be slow.

## Production checklist

- [ ] Unique strong secrets per environment; never reuse development values.
- [ ] `NODE_ENV=production`, `LOG_LEVEL=info`, exact `CORS_ORIGIN`.
- [ ] `AI_PROVIDER` set deliberately (`disabled` is safe).
- [ ] Seed **not** run; create the first ADMIN with a one-off script or SQL, then provision staff via `/admin/users`.
- [ ] Database backups enabled; `pg_dump` before each migration.
- [ ] `npm audit` reviewed.
- [ ] Privacy notice and consent text in the frontend before collecting real data.

## Creating the first admin in production (one-off)

```bash
# run locally against the production DATABASE_URL, then delete the shell history entry
node --input-type=module -e "
import bcrypt from 'bcryptjs'; import pg from 'pg';
const c = new pg.Client({ connectionString: process.env.DATABASE_URL }); await c.connect();
const hash = await bcrypt.hash(process.env.ADMIN_PASSWORD, 12);
await c.query('INSERT INTO \"User\"(id,name,email,\"passwordHash\",role,\"badgeId\",\"updatedAt\") VALUES (gen_random_uuid(),\$1,\$2,\$3,\'ADMIN\',\$4,now())',
  ['Platform Admin', process.env.ADMIN_EMAIL, hash, 'ADM-' + Date.now()]);
await c.end();"
```

## CI

- Standalone backend CI: `.github/workflows/ci.yml` (`npm ci → typecheck → lint → format:check → build → db:deploy (PostGIS service container) → unit tests → integration tests`).
- Monorepo CI template: [`docs/ci-monorepo.yml`](ci-monorepo.yml) (configured with `working-directory: backend`, `paths: ['backend/**']`, `cache-dependency-path: backend/package-lock.json`) ready to copy to `.github/workflows/backend-ci.yml` in the team monorepo.

> Apple Silicon note: `postgis/postgis:16-3.4` publishes `linux/amd64` only, so `docker-compose.yml` sets `platform: linux/amd64` (runs via Rosetta/QEMU in Docker Desktop). Native alternatives on Apple Silicon are `imresamu/postgis:16-3.4` (multi-arch `arm64`/`amd64`) or local Homebrew `postgresql@16` + `postgis`.
