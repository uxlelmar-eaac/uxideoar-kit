#!/usr/bin/env bash
# Daily backup of everything a redeploy cannot rebuild: the database and the
# assets, studio and agents volumes (renders are regenerable; add them with
# BACKUP_INCLUDE_RENDERS=true). Run it on the VPS host, next to docker-compose.yml:
#
#   ./ops/backup.sh                 # uses ./.env
#   ENV_FILE=/srv/uxideoar/.env ./ops/backup.sh
#
# Cron (03:15 every day):
#   15 3 * * * cd /srv/uxideoar-backend && ./ops/backup.sh >> /var/log/uxideoar-backup.log 2>&1
#
# AI_SECRET_KEY and the JWT secrets are NOT copied here on purpose: keep them in
# a password manager. Without AI_SECRET_KEY the saved AI keys cannot be opened.
set -euo pipefail

log()  { printf '[%s] %s\n' "$(date -u +%FT%TZ)" "$*"; }
fail() { log "ERROR: $*" >&2; exit 1; }

ENV_FILE="${ENV_FILE:-.env}"
[ -f "$ENV_FILE" ] || fail "No encuentro $ENV_FILE (define ENV_FILE)."

read_env() {
  # Last assignment wins, quotes are stripped; the file is never sourced.
  grep -E "^$1=" "$ENV_FILE" | tail -n 1 | cut -d= -f2- | sed -e 's/^"//' -e 's/"$//' -e "s/^'//" -e "s/'$//"
}

APP_SLUG="${APP_SLUG:-$(read_env APP_SLUG)}"
APP_SLUG="${APP_SLUG:-uxideoar}"
DATABASE_URL="${DATABASE_URL:-$(read_env DATABASE_URL)}"
[ -n "$DATABASE_URL" ] || fail "DATABASE_URL está vacía en $ENV_FILE."
# pg_dump rejects Prisma's ?schema=public query string.
PG_URL="${DATABASE_URL%%\?*}"

BACKUP_DIR="${BACKUP_DIR:-/var/backups/${APP_SLUG}}"
BACKUP_KEEP_DAYS="${BACKUP_KEEP_DAYS:-14}"
BACKUP_INCLUDE_RENDERS="${BACKUP_INCLUDE_RENDERS:-false}"
DB_NETWORK="${DB_NETWORK:-rd_${APP_SLUG}}"
BACKEND_CONTAINER="${BACKEND_CONTAINER:-${APP_SLUG}-backend}"
PG_IMAGE="${PG_IMAGE:-postgres:17-bookworm}"

command -v docker >/dev/null || fail "docker no está instalado."
docker inspect "$BACKEND_CONTAINER" >/dev/null 2>&1 || fail "No existe el contenedor $BACKEND_CONTAINER."

STAMP="$(date -u +%Y%m%dT%H%M%SZ)"
TARGET="${BACKUP_DIR}/${STAMP}"
mkdir -p "$TARGET"
chmod 700 "$BACKUP_DIR" "$TARGET"

log "Base de datos → ${TARGET}/database.dump"
docker run --rm --network "$DB_NETWORK" -e PG_URL="$PG_URL" "$PG_IMAGE" \
  sh -c 'pg_dump --format=custom --no-owner --no-privileges "$PG_URL"' > "${TARGET}/database.dump"
[ -s "${TARGET}/database.dump" ] || fail "El volcado de la base quedó vacío."

FOLDERS="assets studio agents"
[ "$BACKUP_INCLUDE_RENDERS" = "true" ] && FOLDERS="$FOLDERS render"
for folder in $FOLDERS; do
  log "Volumen /data/${folder} → ${TARGET}/${folder}.tar.gz"
  docker run --rm --volumes-from "$BACKEND_CONTAINER" -v "${TARGET}:/backup" "$PG_IMAGE" \
    tar -czf "/backup/${folder}.tar.gz" -C /data "$folder"
done

( cd "$TARGET" && sha256sum ./* > SHA256SUMS )
log "Respaldo listo: $(du -sh "$TARGET" | cut -f1)"

if [ -n "${BACKUP_RCLONE_REMOTE:-}" ]; then
  command -v rclone >/dev/null || fail "BACKUP_RCLONE_REMOTE está definido pero rclone no está instalado."
  log "Copia fuera del servidor → ${BACKUP_RCLONE_REMOTE}/${STAMP}"
  rclone copy "$TARGET" "${BACKUP_RCLONE_REMOTE}/${STAMP}"
else
  log "AVISO: sin BACKUP_RCLONE_REMOTE el respaldo solo vive en este servidor."
fi

if [ "$BACKUP_KEEP_DAYS" -gt 0 ]; then
  find "$BACKUP_DIR" -mindepth 1 -maxdepth 1 -type d -mtime "+${BACKUP_KEEP_DAYS}" -print -exec rm -rf {} + \
    | sed 's/^/Borrado por antigüedad: /'
fi
