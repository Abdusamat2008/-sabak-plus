#!/usr/bin/env bash
# Проверка резервной копии: восстановить в пустую локальную БД и убедиться, что таблицы на месте.
# Использование: BACKUP_PASSPHRASE=... scripts/restore-check.sh sabak-ГГГГ-ММ-ДД.dump.gpg
set -euo pipefail
f="${1:?укажите файл копии}"; : "${BACKUP_PASSPHRASE:?задайте BACKUP_PASSPHRASE}"
db="restore_check_$$"; tmp=$(mktemp)
gpg --batch --yes --pinentry-mode loopback --passphrase "$BACKUP_PASSPHRASE" -d "$f" > "$tmp"
createdb "$db"; trap 'dropdb --if-exists "$db"; rm -f "$tmp"' EXIT
pg_restore --no-owner --no-privileges -d "$db" "$tmp" >/dev/null 2>&1 || true
n=$(psql -tA "$db" -c "select count(*) from information_schema.tables where table_schema='public'")
echo "Таблиц в public после восстановления: $n"
[ "$n" -ge 10 ] && echo "ОК: копия читается" || { echo "ПЛОХО: копия пустая или повреждена"; exit 1; }
