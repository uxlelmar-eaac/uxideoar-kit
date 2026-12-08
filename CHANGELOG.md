# Changelog

Formato: [Keep a Changelog](https://keepachangelog.com/es-ES/1.1.0/) ·
Versionado: [SemVer](https://semver.org/lang/es/). Fuente de la versión:
[VERSION.md](VERSION.md).

## [0.1.1] — 2026-12-08

### Corregido
- `uxideoar-kit panel` no encontraba `dist/main.js` (buscaba en `dist/cli/`).
- Standalone del panel: path anidado + symlinks absolutos del CI a `next`.
- DI Nest: `StackModule` importa `ConfigModule`; `StackController` ya no inyecta la interfaz `DockerCliPort`.
- Empaquetado: `cp` del frontend con `dereference: true` y static en la app anidada.

## [0.1.0] — 2026-12-08

Primera versión pública del Uxideoar Kit.

### Añadido
- Instalador de una línea: `scripts/install.sh` (`curl | bash`) e
  `scripts/install.ps1` (`irm | iex`); publican el Release junto a
  `SHA256SUMS`. Smoke aislado: `pnpm smoke:install`.
- CLI `uxideoar-kit`: `panel`, `doctor`, `start`, `stop`, `restart`, `status`,
  `logs`, `update`, `backup`, `restore`, `reset-data`, `uninstall`, `config`,
  con códigos de salida estandarizados (0/1/2/3).
- Panel web local (127.0.0.1:3081) con Inicio, Diagnóstico, Perfiles, Registros
  (SSE), Respaldos y Configuración (zona peligrosa con frases de confirmación).
- API de control local (127.0.0.1:4080) protegida con `X-Kit-Token` de sesión
  (comparación en tiempo constante; el navegador jamás ve el token: lo inyecta
  el BFF del panel).
- Primer arranque: generación CSPRNG de JWT, `AI_SECRET_KEY`, contraseña de
  Postgres y del ROOT (mostrada UNA sola vez), idempotente para siempre.
- Stack del producto: `compose.kit.yml` con Postgres 17, backend y frontend del
  producto en red propia `uxideoar-kit-net`, volúmenes `uxideoar-kit-*` y solo
  puertos de loopback; sidecars opt-in por perfil (`voz`, `motion`, `manim`,
  `avatares`, `worker`, `gpu`).
- `doctor`: Docker CLI/daemon/compose ≥ 2.20, arquitectura, puerto, disco,
  `.env` y GPU NVIDIA.
- Backup/restore con `pg_dump`/`pg_restore` y `tar`, verificación SHA-256 de
  cada archivo; `reset-data` que preserva migraciones y estilos de sistema;
  `uninstall` con purga opcional de datos e imágenes.
- Empaquetado multiplataforma (`scripts/package-release.ts`): Linux amd64/arm64,
  macOS amd64/arm64 y Windows x64 con runtime Node 24 embebido y launcher sin
  requisitos de Node en el equipo.
- Instalador desde el código fuente (`scripts/instalar-kit.ts`).
- CI (`kit-ci.yml`) y release multi-arch a GHCR + smoke E2E de 11 pasos
  (`kit-release.yml`).

### Cambiado
- Sufijos de artefactos alineados con la documentación (`linux-amd64`,
  `darwin-amd64`, …) en `package-release.ts`.

### Requisitos
- Docker Desktop (Windows/macOS) o Docker Engine + Compose v2 ≥ 2.20 (Linux).
- Parches de Fase 0 en `uxideoar-backend`/`uxideoar-frontend` (banderas
  `COOKIE_SECURE`, `LOCAL_HTTP_MODE`, `NEXT_PUBLIC_LOCAL_HTTP_MODE`, volumen de
  avatares y sidecar `matte`), ya aplicados en ambos repos hermanos.
