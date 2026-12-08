#!/usr/bin/env bash
# Restores a backup made by ops/backup.sh. It REPLACES the current database and
# volumes, so it asks for --yes. Stop the app first:
#
#   docker compose stop backend worker
#   ./ops/restore.sh /var/backups/uxideoar/20261114T031500Z --yes
#   docker compose up -d
#
# Practice it on a staging copy before launch: an untested backup is a guess.
set -euo pipefail

log()  { printf '[%s] %s\n' "$(date -u +%FT%TZ)" "$*"; }
fail() { log "ERROR: $*" >&2; exit 1; }

SOURCE="${1:-}"
[ -n "$SOURCE" ] && [ -d "$SOURCE" ] || fail "Uso: $0 <carpeta-del-respaldo> --yes"
[ "${2:-}" = "--yes" ] || fail "Esto reemplaza la base y los volúmenes actuales. Repite con --yes."

ENV_FILE="${ENV_FILE:-.env}"
[ -f "$ENV_FILE" ] || fail "No encuentro $ENV_FILE (define ENV_FILE)."
read_env() {
  grep -E "^$1=" "$ENV_FILE" | tail -n 1 | cut -d= -f2- | sed -e 's/^"//' -e 's/"$//' -e "s/^'//" -e "s/'$//"
}

APP_SLUG="${APP_SLUG:-$(read_env APP_SLUG)}"
APP_SLUG="${APP_SLUG:-uxideoar}"
DATABASE_URL="${DATABASE_URL:-$(read_env DATABASE_URL)}"
[ -n "$DATABASE_URL" ] || fail "DATABASE_URL está vacía en $ENV_FILE."
PG_URL="${DATABASE_URL%%\?*}"
DB_NETWORK="${DB_NETWORK:-rd_${APP_SLUG}}"
BACKEND_CONTAINER="${BACKEND_CONTAINER:-${APP_SLUG}-backend}"
PG_IMAGE="${PG_IMAGE:-postgres:17-bookworm}"

( cd "$SOURCE" && sha256sum --check --quiet SHA256SUMS ) || fail "Las sumas SHA256 no coinciden: el respaldo está dañado."

if [ "$(docker inspect -f '{{.State.Running}}' "$BACKEND_CONTAINER" 2>/dev/null)" = "true" ]; then
  fail "$BACKEND_CONTAINER sigue encendido: detenlo antes (docker compose stop backend worker)."
fi

log "Restaurando la base desde ${SOURCE}/database.dump"
docker run --rm -i --network "$DB_NETWORK" -e PG_URL="$PG_URL" "$PG_IMAGE" \
  sh -c 'pg_restore --clean --if-exists --no-owner --no-privileges --dbname="$PG_URL"' < "${SOURCE}/database.dump"

for archive in "$SOURCE"/*.tar.gz; do
  folder="$(basename "$archive" .tar.gz)"
  log "Restaurando /data/${folder}"
  docker run --rm --volumes-from "$BACKEND_CONTAINER" -v "${SOURCE}:/backup:ro" "$PG_IMAGE" \
    sh -c "find /data/${folder} -mindepth 1 -delete && tar -xzf /backup/${folder}.tar.gz -C /data"
done

log "Restauración completa. Arranca con: docker compose up -d"
