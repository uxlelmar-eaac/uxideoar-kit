#!/usr/bin/env bash
# Sonda de salud del contenedor. Usada por HEALTHCHECK (Dockerfile) y por
# docker-compose. Debe salir 0 si la app responde 200 en /health.
set -euo pipefail
curl -sf --max-time 5 "http://127.0.0.1:${PORT:-4005}/health" >/dev/null || exit 1
