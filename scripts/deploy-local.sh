#!/usr/bin/env bash
# Install as /opt/mathryot/deploy on a dedicated local integration runner.
set -euo pipefail
umask 077
cd /opt/mathryot/repo
[[ "$1" =~ ^[0-9a-f]{40}$ ]]
git fetch origin main
[[ "$(git rev-parse FETCH_HEAD)" == "$1" ]]
git diff --quiet && git diff --cached --quiet
git checkout --detach "$1"
pnpm install --frozen-lockfile
pnpm --filter @workspace/api-server build
PORT=3000 BASE_PATH=/ pnpm --filter @workspace/memory-chat build
docker compose up -d --wait
mkdir -p ../backups
docker compose exec -T db pg_dump -U math -Fc math > "../backups/$(date +%s).dump"
systemctl --user restart mathryot.service
curl --retry 20 --retry-connrefused --retry-delay 2 -fsS http://localhost:3000/api/healthz
