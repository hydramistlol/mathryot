#!/bin/sh
set -eu
umask 077
if [ -n "${MSMTP_CONFIG_BASE64:-}" ]; then
  printf '%s' "$MSMTP_CONFIG_BASE64" | base64 -d > /etc/masikov/msmtprc
  unset MSMTP_CONFIG_BASE64
fi
if [ -n "${PASSWORD_HASHES_BASE64:-}" ]; then
  printf '%s' "$PASSWORD_HASHES_BASE64" | base64 -d > "$COMPROMISED_PASSWORD_FILE"
  unset PASSWORD_HASHES_BASE64
fi
exec node server/index.mjs
