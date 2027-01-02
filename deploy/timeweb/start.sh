#!/bin/sh
set -eu
umask 077
if [ -n "${MSMTP_CONFIG_BASE64:-}" ]; then
  printf '%s' "$MSMTP_CONFIG_BASE64" | base64 -d > /etc/masikov/msmtprc
  unset MSMTP_CONFIG_BASE64
fi
if [ -n "${PASSWORD_HASHES_BASE64:-}" ]; then
  export COMPROMISED_PASSWORD_FILE="${COMPROMISED_PASSWORD_FILE:-/etc/masikov/passwords.sha256}"
  printf '%s' "$PASSWORD_HASHES_BASE64" | base64 -d > "$COMPROMISED_PASSWORD_FILE"
  unset PASSWORD_HASHES_BASE64
fi
if [ -n "${DB_CA_BASE64:-}" ]; then
  printf '%s' "$DB_CA_BASE64" | base64 -d > /etc/masikov/db-ca.pem
  export NODE_EXTRA_CA_CERTS=/etc/masikov/db-ca.pem
  unset DB_CA_BASE64
fi
node bootstrap.cjs
unset MIGRATION_DATABASE_URL
exec node server/index.mjs
