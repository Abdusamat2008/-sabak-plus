#!/usr/bin/env bash
# То же, что sqlcheck.sh, но для обычного Postgres (CI): подключение через PGHOST/PGUSER/PGPASSWORD.
set -e; cd "$(dirname "$0")/.."
psql -q -d postgres -c 'drop database if exists sabak_t' -c 'create database sabak_t'
for r in "anon nologin" "authenticated nologin" "service_role nologin bypassrls"; do psql -q -d postgres -c "create role $r" 2>/dev/null || true; done
[ -f supabase/ci_boot.sql ] && psql -q -v ON_ERROR_STOP=1 -d sabak_t -f supabase/ci_boot.sql
for f in 2 3 4 5 6 7 8 9 10 11 12 13 14 15 16 17; do echo "schema_v$f"; psql -q -v ON_ERROR_STOP=1 -d sabak_t -f supabase/schema_v$f.sql; done
fail=0
for t in supabase/tests_v13.sql supabase/tests_v14.sql supabase/tests_v16.sql supabase/tests_v17.sql; do
  echo "== $t"; out=$(psql -d sabak_t -P pager=off -f "$t" 2>&1); echo "$out" | grep -E "^ f *$|ERROR" && fail=1 || true
done
[ $fail = 0 ] && echo "SQL OK" || { echo "SQL: есть ошибки или проверки f"; exit 1; }
