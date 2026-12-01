#!/usr/bin/env bash
# Membuat ulang basis data uji dari nol: shim Supabase + semua migrasi berurutan (+ seed bila --seed).
set -euo pipefail
DB="${KAS_DB:-kas_uji}"
PSQL="psql -v ON_ERROR_STOP=1 -q"
ADMIN_URL="${KAS_ADMIN_URL:-postgres://postgres:postgres@localhost:5432/postgres}"
BASE_URL="${ADMIN_URL%/*}"
$PSQL "$ADMIN_URL" -c "drop database if exists $DB with (force)" -c "create database $DB"
URL="$BASE_URL/$DB"
DIR="$(cd "$(dirname "$0")/.." && pwd)"
$PSQL "$URL" -f "$DIR/tests/shim-supabase.sql"
for f in "$DIR"/migrations/*.sql; do
  $PSQL "$URL" -f "$f"
done
if [[ "${1:-}" == "--seed" ]]; then
  $PSQL "$URL" -f "$DIR/seed.sql"
fi
echo "OK $URL"
