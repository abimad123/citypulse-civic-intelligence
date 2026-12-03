import 'dotenv/config';
import { defineConfig } from 'prisma/config';

// Prisma ORM 7 configuration. The datasource URL lives here (not in schema.prisma).
// DIRECT_DATABASE_URL (optional) is preferred for migrations when DATABASE_URL points at a
// connection pooler (e.g. Supabase pgBouncer).
//
// `prisma generate` (run on `npm install`) does not need a database, so a fresh clone
// without a .env file must still install. The placeholder below is never connectable;
// migration/seed commands fail fast with a connection error until DATABASE_URL is set.
const url =
  process.env.DIRECT_DATABASE_URL ||
  process.env.DATABASE_URL ||
  'postgresql://set-DATABASE_URL-in-.env@localhost:1/unset';

export default defineConfig({
  schema: 'prisma/schema.prisma',
  migrations: {
    path: 'prisma/migrations',
    seed: 'tsx prisma/seed.ts',
  },
  datasource: { url },
});
