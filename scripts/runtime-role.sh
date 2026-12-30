#!/usr/bin/env bash
# Provision only the dedicated local Compose role. Do not alter an existing login.
set -euo pipefail
[[ "${MASIKOV_RUNTIME_PASSWORD:-}" =~ ^[0-9a-f]{64}$ ]] || exit 1
{
  printf "\\\\set role_password %s\n" "$MASIKOV_RUNTIME_PASSWORD"
  cat <<'SQL'
SELECT format('CREATE ROLE masikov_runtime LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS PASSWORD %L', :'role_password')
WHERE NOT EXISTS (SELECT FROM pg_roles WHERE rolname='masikov_runtime')
\gexec
DO $$
BEGIN
 IF EXISTS (SELECT FROM pg_roles WHERE rolname='masikov_runtime' AND
  (rolsuper OR rolcreatedb OR rolcreaterole OR rolreplication OR rolbypassrls OR NOT rolcanlogin))
 OR EXISTS (SELECT FROM pg_auth_members WHERE member='masikov_runtime'::regrole)
 OR EXISTS (SELECT FROM pg_database WHERE datname=current_database() AND datdba='masikov_runtime'::regrole)
 OR EXISTS (SELECT FROM pg_tables WHERE schemaname='public' AND tableowner='masikov_runtime')
 THEN RAISE EXCEPTION 'Unexpected privileges on the local runtime role'; END IF;
END $$;
SQL
  cat lib/db/runtime-grants.sql
} | docker compose exec -T db psql -X -q -U math -d math -v ON_ERROR_STOP=1 -v app_role=masikov_runtime
