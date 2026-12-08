#!/usr/bin/env bash
# Arranque del contenedor de la aplicación.
#   -e  aborta al primer fallo
#   -u  aborta al usar una variable no definida
#   -o pipefail  el código de salida de una tubería es el del primer fallo
set -euo pipefail

log()  { printf '%s\n' "$*"; }
fail() { printf 'ERROR: %s\n' "$*" >&2; exit 1; }

# ── DATABASE_URL: parseo robusto ─────────────────────────────────────────────
# El parseo anterior era una regex frágil sobre la URL completa: fallaba con
# contraseñas que contienen '@' o ':', con IPv6 y cuando el puerto se omite.
# Aquí se recorta primero la parte de credenciales (todo hasta el ÚLTIMO '@')
# y solo después se separan host y puerto.
parse_database_url() {
  local url="${DATABASE_URL:-}"
  [ -n "$url" ] || fail "DATABASE_URL no está definida."

  # Quita el esquema (postgresql:// o postgres://).
  local rest="${url#*://}"
  # Quita credenciales: se corta por el ÚLTIMO '@' para tolerar '@' en la contraseña.
  local hostport="${rest##*@}"
  # Quita ruta (/db) y query (?schema=...).
  hostport="${hostport%%/*}"
  hostport="${hostport%%\?*}"

  if [[ "$hostport" == \[*\]* ]]; then
    # IPv6 literal: [::1]:5432
    DB_HOST="${hostport%%\]*}"
    DB_HOST="${DB_HOST#\[}"
    local tail="${hostport##*\]}"
    DB_PORT="${tail#:}"
  else
    DB_HOST="${hostport%%:*}"
    if [[ "$hostport" == *:* ]]; then
      DB_PORT="${hostport##*:}"
    else
      DB_PORT=""
    fi
  fi

  # Puerto por defecto de PostgreSQL si la URL no lo especifica.
  [ -n "$DB_PORT" ] || DB_PORT=5432

  [ -n "$DB_HOST" ] || fail "No se pudo extraer el host de DATABASE_URL."
  case "$DB_PORT" in
    ''|*[!0-9]*) fail "Puerto inválido extraído de DATABASE_URL: '$DB_PORT'." ;;
  esac
}

# ── Espera a la base de datos con backoff exponencial ────────────────────────
wait_for_db() {
  local max_attempts="${DB_WAIT_MAX_ATTEMPTS:-10}"   # ~10 intentos
  local delay="${DB_WAIT_INITIAL_DELAY:-1}"          # segundos, se duplica
  local max_delay="${DB_WAIT_MAX_DELAY:-30}"
  local attempt=1

  log "Esperando a la base de datos en ${DB_HOST}:${DB_PORT} (máx. ${max_attempts} intentos)..."

  while [ "$attempt" -le "$max_attempts" ]; do
    if nc -z "$DB_HOST" "$DB_PORT" 2>/dev/null; then
      log "Base de datos disponible en ${DB_HOST}:${DB_PORT} (intento ${attempt})."
      return 0
    fi

    if [ "$attempt" -eq "$max_attempts" ]; then
      break
    fi

    log "Intento ${attempt}/${max_attempts}: sin respuesta. Reintentando en ${delay}s..."
    sleep "$delay"
    delay=$(( delay * 2 ))
    [ "$delay" -le "$max_delay" ] || delay="$max_delay"
    attempt=$(( attempt + 1 ))
  done

  cat >&2 <<MSG
ERROR: no se pudo conectar a la base de datos tras ${max_attempts} intentos.
  Host: ${DB_HOST}
  Port: ${DB_PORT}
Comprueba que:
  - El contenedor de PostgreSQL está levantado y sano.
  - App y base de datos comparten la MISMA red de Docker.
  - El host de DATABASE_URL es el nombre del servicio/contenedor, no 'localhost'.
MSG
  return 1
}

parse_database_url
wait_for_db || fail "Arranque abortado: la base de datos no está accesible."

# ── Migraciones ──────────────────────────────────────────────────────────────
# El seed del ROOT corre al arrancar y necesita las tablas, así que
# `migrate deploy` (idempotente, solo aplica lo pendiente) va antes de Node.
# Con varias réplicas o un worker aparte, deja RUN_MIGRATIONS=true en UNA sola
# y false en las demás (o córrelo en una etapa de release del pipeline).
if [ "${RUN_MIGRATIONS:-true}" = "true" ]; then
  log "Aplicando migraciones pendientes de Prisma..."
  node_modules/.bin/prisma migrate deploy || fail "prisma migrate deploy falló; revisa DATABASE_URL y el historial de migraciones."
else
  log "INFO: RUN_MIGRATIONS=false; las migraciones se aplican fuera de este contenedor."
fi

# ── Arranque de la aplicación ────────────────────────────────────────────────
# `nest build` emite siempre en dist/main.js (sourceRoot=src). Sin fallback a
# dist/src/main.js: si la ruta no existe, el build está roto y debe fallar.
MAIN_FILE="dist/main.js"
if [ ! -f "$MAIN_FILE" ]; then
  printf 'ERROR: no se encontró %s. El build no se generó correctamente.\n' "$MAIN_FILE" >&2
  find dist -name 'main.js' 2>/dev/null >&2 || true
  exit 1
fi

log "Iniciando aplicación"
log "  NODE_ENV: ${NODE_ENV:-not set}"
log "  PORT:     ${PORT:-not set}"
log "  DB:       ${DB_HOST}:${DB_PORT}"
log "  Ejecutando: node ${MAIN_FILE}"

exec node --trace-warnings --unhandled-rejections=strict "$MAIN_FILE"
