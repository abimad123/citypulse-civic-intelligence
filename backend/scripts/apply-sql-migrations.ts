/**
 * Fallback migration runner.
 *
 * Normal path: `npm run db:migrate` (prisma migrate deploy).
 * This script exists for environments where the Prisma schema-engine binary
 * cannot be downloaded (e.g. restricted CI sandboxes). It applies the SQL files in
 * prisma/migrations in order and records them in `_prisma_migrations` using the
 * same table layout and SHA-256 checksums Prisma uses, so a later
 * `prisma migrate deploy` treats them as already applied.
 *
 * Usage: DATABASE_URL=... npm run db:migrate:sql
 */
import 'dotenv/config';
import { createHash, randomUUID } from 'node:crypto';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import pg from 'pg';

const url = process.env.DATABASE_URL;
if (!url) {
  console.error('DATABASE_URL is not set');
  process.exit(1);
}

const migrationsDir = path.resolve('prisma/migrations');
const client = new pg.Client({ connectionString: url });

async function main(): Promise<void> {
  await client.connect();
  await client.query(`CREATE TABLE IF NOT EXISTS "_prisma_migrations" (
    "id" VARCHAR(36) PRIMARY KEY NOT NULL,
    "checksum" VARCHAR(64) NOT NULL,
    "finished_at" TIMESTAMPTZ,
    "migration_name" VARCHAR(255) NOT NULL,
    "logs" TEXT,
    "rolled_back_at" TIMESTAMPTZ,
    "started_at" TIMESTAMPTZ NOT NULL DEFAULT now(),
    "applied_steps_count" INTEGER NOT NULL DEFAULT 0
  )`);
  const applied = new Set(
    (
      await client.query<{ migration_name: string }>(
        'SELECT migration_name FROM "_prisma_migrations" WHERE finished_at IS NOT NULL AND rolled_back_at IS NULL',
      )
    ).rows.map((r) => r.migration_name),
  );
  const dirs = readdirSync(migrationsDir)
    .filter((d) => statSync(path.join(migrationsDir, d)).isDirectory())
    .sort();
  for (const dir of dirs) {
    if (applied.has(dir)) {
      console.log(`skip   ${dir}`);
      continue;
    }
    const sql = readFileSync(path.join(migrationsDir, dir, 'migration.sql'), 'utf8');
    const checksum = createHash('sha256').update(sql).digest('hex');
    const id = randomUUID();
    await client.query('BEGIN');
    try {
      await client.query(sql);
      await client.query(
        `INSERT INTO "_prisma_migrations" (id, checksum, finished_at, migration_name, applied_steps_count)
         VALUES ($1, $2, now(), $3, 1)`,
        [id, checksum, dir],
      );
      await client.query('COMMIT');
      console.log(`apply  ${dir}`);
    } catch (err) {
      await client.query('ROLLBACK');
      throw err;
    }
  }
}

main()
  .catch((err: unknown) => {
    console.error(err);
    process.exitCode = 1;
  })
  .finally(() => void client.end());
