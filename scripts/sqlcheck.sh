#!/usr/bin/env bash
# Прогон SQL-схем v2..vN на чистой временной БД (нужен локальный Postgres 16). Использование: scripts/sqlcheck.sh [tests_vN.sql ...]
set -e
cd "$(dirname "$0")/.."
pg_ctlcluster 16 main start 2>/dev/null || true; sleep 2
PSQL="su postgres -c"
su postgres -c "psql -q -c 'drop database if exists sabak_t' -c 'create database sabak_t'" >/dev/null
run() { su postgres -c "psql -q -v ON_ERROR_STOP=1 -d sabak_t" < "$1"; }
for r in "anon nologin" "authenticated nologin" "service_role nologin bypassrls"; do su postgres -c "psql -q -c 'create role $r'" 2>/dev/null || true; done
run /tmp/boot2.sql
for f in 2 3 4 5 6 7 8 9 10 11 12 13 14 15 16 17; do echo "schema_v$f"; run supabase/schema_v$f.sql 2>&1 | grep -iE "error" | head -3 || true; done
for t in "$@"; do echo "== $t"; su postgres -c "psql -d sabak_t -P pager=off" < "$t" 2>&1 | head -400; done
