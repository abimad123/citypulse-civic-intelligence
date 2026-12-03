#!/bin/sh
set -e
# Optionally apply pending migrations before starting (set RUN_MIGRATIONS=true).
if [ "$RUN_MIGRATIONS" = "true" ]; then
  echo "Applying database migrations..."
  npx prisma migrate deploy
fi
exec node dist/server.js
