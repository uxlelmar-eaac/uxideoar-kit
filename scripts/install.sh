#!/usr/bin/env bash
# Instalador oficial del Uxideoar Kit (Linux / macOS / Git Bash).
#
# Uso:
#   curl -fsSL https://github.com/uxlelmar-eaac/uxideoar-kit/releases/latest/download/install.sh | bash
#   curl -fsSL …/install.sh | bash -s -- --version 0.1.0
#   VERSION=0.1.0 bash install.sh
#
# Variables:
#   VERSION / UXIDEOAR_KIT_VERSION  — versión sin "v" (default: latest)
#   UXIDEOAR_KIT_HOME               — directorio de datos (default: ~/.uxideoar-kit)
#   UXIDEOAR_KIT_REPO               — owner/repo de GitHub (default: uxlelmar-eaac/uxideoar-kit)
#   UXIDEOAR_KIT_DOWNLOAD_BASE      — base URL alternativa (tests/smoke; sin API de GitHub)
#   UXIDEOAR_KIT_SKIP_DOCKER_CHECK  — si es "1", no exige docker en PATH
#
# El paquete se instala en $UXIDEOAR_KIT_HOME/app y el comando en ~/.local/bin.

set -euo pipefail

readonly REPO_DEFAULT="uxlelmar-eaac/uxideoar-kit"
readonly BIN_DIR="${HOME}/.local/bin"
readonly RED=$'\033[0;31m'
readonly MUTED=$'\033[0;2m'
readonly NC=$'\033[0m'

REPO="${UXIDEOAR_KIT_REPO:-$REPO_DEFAULT}"
REQUESTED_VERSION="${VERSION:-${UXIDEOAR_KIT_VERSION:-}}"
DOWNLOAD_BASE="${UXIDEOAR_KIT_DOWNLOAD_BASE:-}"
SKIP_DOCKER_CHECK="${UXIDEOAR_KIT_SKIP_DOCKER_CHECK:-0}"
REQUESTED_SHORTCUTS="${UXIDEOAR_KIT_SHORTCUTS:-}"
NO_SHORTCUTS=0
SHOW_HELP=0
# Global: el trap EXIT debe verlo tras salir de main (set -u).
INSTALL_TMP=""

usage() {
  cat <<'EOF'
Instala Uxideoar Kit desde el GitHub Release correspondiente.

Uso:
  curl -fsSL https://github.com/uxlelmar-eaac/uxideoar-kit/releases/latest/download/install.sh | bash
  curl -fsSL …/install.sh | bash -s -- --version 0.1.0
  bash install.sh [--version X] [--shortcuts menu,desktop,taskbar] [--no-shortcuts] [--help]

Variables de entorno:
  VERSION / UXIDEOAR_KIT_VERSION   Versión (sin v). Por defecto: latest.
  UXIDEOAR_KIT_HOME                Directorio de datos del Kit.
  UXIDEOAR_KIT_DOWNLOAD_BASE       Base URL de artefactos (tests).
  UXIDEOAR_KIT_SKIP_DOCKER_CHECK=1 Omite la comprobación de Docker.
  UXIDEOAR_KIT_SHORTCUTS           Accesos directos sin preguntar (ej: menu,desktop).
EOF
}

while [[ $# -gt 0 ]]; do
  case "$1" in
    -h | --help)
      SHOW_HELP=1
      shift
      ;;
    -v | --version)
      if [[ -z "${2:-}" ]]; then
        echo "${RED}Error: --version requiere un valor.${NC}" >&2
        exit 1
      fi
      REQUESTED_VERSION="$2"
      shift 2
      ;;
    --shortcuts | --accesos)
      if [[ -z "${2:-}" ]]; then
        echo "${RED}Error: --shortcuts requiere un valor (ej: menu,desktop).${NC}" >&2
        exit 1
      fi
      REQUESTED_SHORTCUTS="$2"
      shift 2
      ;;
    --no-shortcuts | --sin-accesos)
      NO_SHORTCUTS=1
      shift
      ;;
    *)
      echo "${RED}Opción desconocida: $1${NC}" >&2
      usage >&2
      exit 1
      ;;
  esac
done

if [[ "$SHOW_HELP" -eq 1 ]]; then
  usage
  exit 0
fi

info() { echo "${MUTED}$*${NC}"; }
fail() {
  echo "${RED}Error: $*${NC}" >&2
  exit 1
}

kit_home() {
  if [[ -n "${UXIDEOAR_KIT_HOME:-}" ]]; then
    # Expandir ~ si el usuario lo pasó literal.
    local raw="$UXIDEOAR_KIT_HOME"
    raw="${raw/#\~/$HOME}"
    (cd "$(dirname "$raw")" 2>/dev/null && echo "$(pwd)/$(basename "$raw")") || echo "$raw"
    return
  fi
  echo "${HOME}/.uxideoar-kit"
}

detect_platform() {
  local raw_os arch os
  raw_os="$(uname -s)"
  arch="$(uname -m)"

  case "$raw_os" in
    Linux*) os="linux" ;;
    Darwin*) os="darwin" ;;
    MINGW* | MSYS* | CYGWIN*) os="win" ;;
    *) fail "Sistema no soportado: $raw_os" ;;
  esac

  case "$arch" in
    x86_64 | amd64) arch="amd64" ;;
    aarch64 | arm64) arch="arm64" ;;
    *) fail "Arquitectura no soportada: $arch" ;;
  esac

  # Rosetta: uname puede reportar x86_64 en Apple Silicon.
  if [[ "$os" == "darwin" && "$arch" == "amd64" ]]; then
    local rosetta
    rosetta="$(sysctl -n sysctl.proc_translated 2>/dev/null || echo 0)"
    if [[ "$rosetta" == "1" ]]; then
      arch="arm64"
    fi
  fi

  if [[ "$os" == "win" ]]; then
    if [[ "$arch" != "amd64" ]]; then
      fail "En Windows solo se publica win-x64 (detectado: $arch)."
    fi
    echo "win-x64"
    return
  fi

  echo "${os}-${arch}"
}

need_cmd() {
  command -v "$1" >/dev/null 2>&1 || fail "Falta el comando '$1'."
}

check_docker() {
  if [[ "$SKIP_DOCKER_CHECK" == "1" ]]; then
    return 0
  fi
  if ! command -v docker >/dev/null 2>&1; then
    fail "Docker no está en el PATH. Instálalo primero (https://docs.docker.com/get-docker/ o curl -fsSL https://get.docker.com | sh) y vuelve a ejecutar el instalador."
  fi
  if ! docker info >/dev/null 2>&1; then
    echo "${RED}Aviso: 'docker' existe pero el daemon no responde. Abre Docker Desktop o arranca el servicio antes de usar el Kit.${NC}" >&2
  fi
}

# Imprime: tag  version_sin_v
resolve_release() {
  local requested="$1"
  local tag version api_url json

  if [[ -n "$DOWNLOAD_BASE" ]]; then
    if [[ -z "$requested" ]]; then
      # Smoke: el directorio de fixtures debe tener un único tarball reconocible
      # o VERSION fijada. Sin API: exigimos VERSION.
      fail "Con UXIDEOAR_KIT_DOWNLOAD_BASE debes pasar --version / VERSION."
    fi
    version="${requested#v}"
    echo "v${version} ${version}"
    return
  fi

  need_cmd curl
  if [[ -z "$requested" ]]; then
    api_url="https://api.github.com/repos/${REPO}/releases/latest"
  else
    version="${requested#v}"
    api_url="https://api.github.com/repos/${REPO}/releases/tags/v${version}"
  fi

  json="$(curl -fsSL "$api_url")" || fail "No se pudo consultar ${api_url}. ¿Existe el Release público?"
  tag="$(printf '%s' "$json" | sed -n 's/.*"tag_name"[[:space:]]*:[[:space:]]*"\([^"]*\)".*/\1/p' | head -n1)"
  [[ -n "$tag" ]] || fail "La respuesta de GitHub no trae tag_name."
  version="${tag#v}"
  echo "${tag} ${version}"
}

archive_name() {
  local version="$1"
  local platform="$2"
  if [[ "$platform" == "win-x64" ]]; then
    echo "uxideoar-kit-${version}-win-x64.zip"
  else
    echo "uxideoar-kit-${version}-${platform}.tar.gz"
  fi
}

download_url() {
  local tag="$1"
  local file="$2"
  if [[ -n "$DOWNLOAD_BASE" ]]; then
    local base="${DOWNLOAD_BASE%/}"
    echo "${base}/${file}"
    return
  fi
  echo "https://github.com/${REPO}/releases/download/${tag}/${file}"
}

verify_sha256() {
  local archive_path="$1"
  local sums_path="$2"
  local archive_base expected actual line

  archive_base="$(basename "$archive_path")"
  line="$(grep -E "[[:space:]]${archive_base}\$" "$sums_path" | head -n1 || true)"
  [[ -n "$line" ]] || fail "SHA256SUMS no contiene ${archive_base}."
  expected="$(printf '%s' "$line" | awk '{print $1}')"

  if command -v sha256sum >/dev/null 2>&1; then
    actual="$(sha256sum "$archive_path" | awk '{print $1}')"
  elif command -v shasum >/dev/null 2>&1; then
    actual="$(shasum -a 256 "$archive_path" | awk '{print $1}')"
  else
    fail "Necesitas sha256sum o shasum para verificar el paquete."
  fi

  [[ "$actual" == "$expected" ]] || fail "Checksum inválido para ${archive_base} (esperado ${expected}, obtenido ${actual})."
}

extract_archive() {
  local archive_path="$1"
  local dest="$2"
  mkdir -p "$dest"
  case "$archive_path" in
    *.tar.gz)
      need_cmd tar
      tar -xzf "$archive_path" -C "$dest"
      ;;
    *.zip)
      if command -v unzip >/dev/null 2>&1; then
        unzip -q "$archive_path" -d "$dest"
      elif command -v python3 >/dev/null 2>&1; then
        python3 -I -m zipfile -e "$archive_path" "$dest"
      else
        fail "Necesitas unzip o python3 para descomprimir el zip."
      fi
      ;;
    *)
      fail "Formato de archivo desconocido: $archive_path"
      ;;
  esac
}

install_wrapper() {
  local app_dir="$1"
  local platform="$2"
  local launcher wrapper

  mkdir -p "$BIN_DIR"

  if [[ "$platform" == "win-x64" ]]; then
    launcher="${app_dir}/uxideoar-kit.cmd"
    [[ -f "$launcher" ]] || fail "Falta el launcher en el paquete: $launcher"
    wrapper="${BIN_DIR}/uxideoar-kit"
    cat >"$wrapper" <<EOF
#!/bin/sh
# Wrapper instalado por install.sh del Uxideoar Kit.
exec "$(printf '%s' "$launcher" | sed 's/"/\\"/g')" "\$@"
EOF
    # En Git Bash también conviene un .cmd junto al bin.
    cat >"${BIN_DIR}/uxideoar-kit.cmd" <<EOF
@echo off
"${launcher}" %*
EOF
  else
    launcher="${app_dir}/uxideoar-kit"
    [[ -x "$launcher" || -f "$launcher" ]] || fail "Falta el launcher en el paquete: $launcher"
    chmod +x "$launcher" 2>/dev/null || true
    wrapper="${BIN_DIR}/uxideoar-kit"
    cat >"$wrapper" <<EOF
#!/bin/sh
# Wrapper instalado por install.sh del Uxideoar Kit.
exec "$(printf '%s' "$launcher")" "\$@"
EOF
  fi
  chmod +x "$wrapper" 2>/dev/null || true
}

copy_compose_into_home() {
  local home_dir="$1"
  local app_dir="$2"
  if [[ -f "${app_dir}/compose.kit.yml" ]]; then
    cp -f "${app_dir}/compose.kit.yml" "${home_dir}/compose.kit.yml"
  fi
  if [[ -f "${app_dir}/.env.kit.example" ]]; then
    cp -f "${app_dir}/.env.kit.example" "${home_dir}/.env.kit.example"
  fi
}

main() {
  echo "== Instalador del Uxideoar Kit =="
  need_cmd curl
  check_docker

  local platform home_dir tag version archive sums stage app_dir extracted
  platform="$(detect_platform)"
  home_dir="$(kit_home)"
  mkdir -p "$home_dir"

  read -r tag version <<<"$(resolve_release "$REQUESTED_VERSION")"
  archive="$(archive_name "$version" "$platform")"
  sums="SHA256SUMS"

  info "Plataforma: ${platform}"
  info "Versión:    ${version} (${tag})"
  info "Destino:    ${home_dir}/app"

  INSTALL_TMP="$(mktemp -d "${TMPDIR:-/tmp}/uxideoar-kit-install.XXXXXX")"
  trap 'rm -rf "${INSTALL_TMP}"' EXIT

  info "Descargando ${archive} ..."
  curl -fsSL "$(download_url "$tag" "$archive")" -o "${INSTALL_TMP}/${archive}" \
    || fail "No se pudo descargar ${archive}."
  info "Descargando SHA256SUMS ..."
  curl -fsSL "$(download_url "$tag" "$sums")" -o "${INSTALL_TMP}/${sums}" \
    || fail "No se pudo descargar SHA256SUMS."

  verify_sha256 "${INSTALL_TMP}/${archive}" "${INSTALL_TMP}/${sums}"
  info "Checksum OK."

  stage="${INSTALL_TMP}/stage"
  mkdir -p "$stage"
  extract_archive "${INSTALL_TMP}/${archive}" "$stage"

  # El tarball/zip trae un directorio raíz uxideoar-kit-<ver>-<platform>/.
  extracted="$(find "$stage" -mindepth 1 -maxdepth 1 -type d | head -n1)"
  [[ -n "$extracted" ]] || fail "El archivo descargado no contiene un directorio de paquete."

  if [[ -x "${BIN_DIR}/uxideoar-kit" && -z "$DOWNLOAD_BASE" ]]; then
    "${BIN_DIR}/uxideoar-kit" close >/dev/null 2>&1 || true
  fi

  app_dir="${home_dir}/app"
  rm -rf "${home_dir}/app.next"
  mv "$extracted" "${home_dir}/app.next"
  rm -rf "$app_dir"
  mv "${home_dir}/app.next" "$app_dir"

  copy_compose_into_home "$home_dir" "$app_dir"
  install_wrapper "$app_dir" "$platform"
  configure_shortcuts "$home_dir" "$app_dir"

  echo
  echo "Instalación completada."
  if [[ ":${PATH}:" != *":${BIN_DIR}:"* ]]; then
    echo "Añade al PATH si falta:"
    echo "  export PATH=\"\$PATH:${BIN_DIR}\""
  fi
  echo
  echo "Siguiente paso:"
  echo "  Abre Uxideoar desde el acceso directo o ejecuta: uxideoar-kit open"
  echo "  # se inicia en segundo plano (sin terminal) en http://127.0.0.1:3080/app"
  echo "  # puedes cambiar tus accesos directos luego con: uxideoar-kit shortcuts --set menu,desktop"
}

configure_shortcuts() {
  local home_dir="$1"
  local app_dir="$2"

  if [[ "$NO_SHORTCUTS" -eq 1 ]]; then
    return 0
  fi

  # En tests de smoke con fixture mínimo no invocamos shortcuts.
  if [[ -n "$DOWNLOAD_BASE" && -z "$REQUESTED_SHORTCUTS" ]]; then
    return 0
  fi

  if [[ -f "${app_dir}/icon.png" ]]; then
    cp -f "${app_dir}/icon.png" "${home_dir}/icon.png" 2>/dev/null || true
  fi
  if [[ -f "${app_dir}/icon.ico" ]]; then
    cp -f "${app_dir}/icon.ico" "${home_dir}/icon.ico" 2>/dev/null || true
  fi

  local spec="$REQUESTED_SHORTCUTS"
  if [[ -z "$spec" ]]; then
    if [[ -z "${CI:-}" && -r /dev/tty && -w /dev/tty ]]; then
      echo
      echo "¿Dónde quieres crear accesos directos de Uxideoar (para abrir sin terminal)?"
      echo "  1) Menú de aplicaciones (cajón de apps) [predeterminado]"
      echo "  2) Menú de aplicaciones + Escritorio"
      echo "  3) Menú de aplicaciones + Escritorio + Barra de tareas / Dock"
      echo "  4) Ninguno (solo desde terminal)"
      local choice=""
      printf "Elige una opción [1-4] (Enter = 1): " >/dev/tty
      IFS= read -r choice </dev/tty || choice="1"
      case "${choice:-1}" in
        1) spec="menu" ;;
        2) spec="menu,desktop" ;;
        3) spec="menu,desktop,taskbar" ;;
        4) spec="none" ;;
        *) spec="menu" ;;
      esac
    elif [[ -z "${CI:-}" ]]; then
      spec="menu"
    else
      return 0
    fi
  fi

  if [[ "$spec" == "none" || "$spec" == "ninguno" ]]; then
    return 0
  fi

  UXIDEOAR_KIT_HOME="$home_dir" "${BIN_DIR}/uxideoar-kit" shortcuts --set "$spec" || true
}

main
