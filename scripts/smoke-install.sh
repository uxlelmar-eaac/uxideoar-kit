#!/usr/bin/env bash
# Smoke del instalador curl|bash sin red de GitHub.
# Monta un fixture mínimo (launcher + SHA256SUMS), sirve por HTTP local,
# ejecuta scripts/install.sh con UXIDEOAR_KIT_DOWNLOAD_BASE y comprueba
# que quedan app/ y el wrapper.
#
# Uso (desde la raíz del monorepo uxideoar-kit):
#   pnpm smoke:install
#   bash scripts/smoke-install.sh

set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
VERSION="0.0.0-smoke"
PLATFORM="linux-amd64"

case "$(uname -s)-$(uname -m)" in
  Linux-x86_64 | Linux-amd64) PLATFORM="linux-amd64" ;;
  Linux-aarch64 | Linux-arm64) PLATFORM="linux-arm64" ;;
  Darwin-arm64) PLATFORM="darwin-arm64" ;;
  Darwin-x86_64) PLATFORM="darwin-amd64" ;;
  *)
    echo "Plataforma de smoke no contemplada; se usa linux-amd64."
    PLATFORM="linux-amd64"
    ;;
esac

PKG_NAME="uxideoar-kit-${VERSION}-${PLATFORM}"
WORK="$(mktemp -d "${TMPDIR:-/tmp}/uxideoar-kit-smoke-install.XXXXXX")"
HOME_DIR="${WORK}/kit-home"
FIXTURE="${WORK}/fixture"
STAGE="${FIXTURE}/stage/${PKG_NAME}"
SERVER_PID=""

cleanup() {
  if [[ -n "${SERVER_PID}" ]] && kill -0 "${SERVER_PID}" 2>/dev/null; then
    kill "${SERVER_PID}" 2>/dev/null || true
    wait "${SERVER_PID}" 2>/dev/null || true
  fi
  rm -rf "${WORK}"
}
trap cleanup EXIT

mkdir -p "${STAGE}" "${HOME_DIR}" "${FIXTURE}"

cat >"${STAGE}/uxideoar-kit" <<'EOF'
#!/bin/sh
echo "uxideoar-kit-smoke-ok $*"
EOF
chmod +x "${STAGE}/uxideoar-kit"
printf '%s\n' '# fixture smoke' 'services: {}' >"${STAGE}/compose.kit.yml"
: >"${STAGE}/.env.kit.example"

tar -czf "${FIXTURE}/${PKG_NAME}.tar.gz" -C "${FIXTURE}/stage" "${PKG_NAME}"
(
  cd "${FIXTURE}"
  sha256sum "${PKG_NAME}.tar.gz" >SHA256SUMS
)

PORT="$(
  python3 -c 'import socket; s=socket.socket(); s.bind(("127.0.0.1",0)); print(s.getsockname()[1]); s.close()'
)"

(
  cd "${FIXTURE}"
  exec python3 -m http.server "${PORT}" --bind 127.0.0.1
) >/dev/null 2>&1 &
SERVER_PID=$!

for _ in $(seq 1 50); do
  if curl -fsS "http://127.0.0.1:${PORT}/SHA256SUMS" >/dev/null 2>&1; then
    break
  fi
  sleep 0.05
done

export HOME="${WORK}"
export UXIDEOAR_KIT_HOME="${HOME_DIR}"
export UXIDEOAR_KIT_DOWNLOAD_BASE="http://127.0.0.1:${PORT}"
export UXIDEOAR_KIT_SKIP_DOCKER_CHECK=1
export VERSION="${VERSION}"

bash "${ROOT}/scripts/install.sh"

[[ -x "${HOME_DIR}/app/uxideoar-kit" ]] || {
  echo "FALLO: no existe el launcher en ${HOME_DIR}/app"
  exit 1
}
[[ -x "${WORK}/.local/bin/uxideoar-kit" ]] || {
  echo "FALLO: no existe el wrapper en ${WORK}/.local/bin/uxideoar-kit"
  exit 1
}
[[ -f "${HOME_DIR}/compose.kit.yml" ]] || {
  echo "FALLO: no se copió compose.kit.yml al home del Kit"
  exit 1
}

out="$("${WORK}/.local/bin/uxideoar-kit" panel)"
echo "${out}" | grep -q "uxideoar-kit-smoke-ok" || {
  echo "FALLO: el wrapper no invocó el launcher (${out})"
  exit 1
}

echo "OK smoke-install (${PLATFORM} ${VERSION})"
