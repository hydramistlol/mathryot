#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
if [[ ! -e .env ]]; then
  (umask 077; echo "POSTGRES_PASSWORD=$(openssl rand -hex 24)" > .env)
fi
if ! grep -q "^BETTER_AUTH_SECRET=" .env; then
  printf "\nBETTER_AUTH_SECRET=%s\n" "$(openssl rand -hex 32)" >> .env
fi
chmod 600 .env
source .env
if [[ -z ${APP_DATABASE_URL:-} && -z ${MASIKOV_RUNTIME_PASSWORD:-} ]]; then
  MASIKOV_RUNTIME_PASSWORD=$(openssl rand -hex 32)
  printf '\nMASIKOV_RUNTIME_PASSWORD=%s\n' "$MASIKOV_RUNTIME_PASSWORD" >> .env
fi
export BETTER_AUTH_SECRET
export COMPROMISED_PASSWORD_FILE TRUST_LOCAL_PROXY
export PORT="${PORT:-3000}"
export APP_ORIGIN="${APP_ORIGIN:-http://localhost:$PORT}"
docker compose up -d --wait
docker compose exec -T db psql -U math -v ON_ERROR_STOP=1 < lib/db/migrations/001_accounts.sql
if [[ -n ${APP_DATABASE_URL:-} ]]; then
  export DATABASE_URL="$APP_DATABASE_URL"
else
  MASIKOV_RUNTIME_PASSWORD="$MASIKOV_RUNTIME_PASSWORD" bash scripts/runtime-role.sh
  export DATABASE_URL="postgres://masikov_runtime:${MASIKOV_RUNTIME_PASSWORD}@127.0.0.1:55432/math"
fi
unset POSTGRES_PASSWORD MASIKOV_RUNTIME_PASSWORD APP_DATABASE_URL
if [[ ${1:-} != --built ]]; then
  (cd artifacts/api-server && node build.mjs)
  (cd artifacts/memory-chat && PORT=3000 BASE_PATH=/ node_modules/.bin/vite build)
fi
export WEB_ROOT="$PWD/artifacts/memory-chat/dist/public"
export NODE_ENV=production
exec node artifacts/api-server/dist/index.mjs
