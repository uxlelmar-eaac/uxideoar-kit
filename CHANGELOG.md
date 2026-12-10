# Changelog

Formato: [Keep a Changelog](https://keepachangelog.com/es-ES/1.1.0/) ·
Versionado: [SemVer](https://semver.org/lang/es/). Fuente de la versión:
[VERSION.md](VERSION.md).

## [0.3.1] — 2026-12-09

### Añadido
- Flujo de inicio de sesión y vinculación 1-Click directamente en la pantalla de arranque ([splash.html.ts](uxideoar-kit-backend/src/gateway/splash.html.ts)) cuando el Kit en modo `cloud-agent` aún no está vinculado, con detección automática de aprobación y arranque inmediato del motor local.
- Arranque en segundo plano sin ventana de terminal en `uxideoar-kit open` / `uxideoar-kit panel` (con detección de instancia ya activa para evitar duplicados y `uxideoar-kit close` para detener el servicio local).
- Accesos directos configurables (Menú de aplicaciones / Menú Inicio, Escritorio y Barra de tareas / Dock) con icono oficial empaquetado, seleccionables durante la instalación (`install.sh` / `install.ps1`), por CLI (`uxideoar-kit shortcuts`) y desde la app (**Motor local → Ajustes**).

### Corregido
- Bloqueo circular en instalaciones nuevas donde el motor local no podía iniciar por falta de cuenta vinculada y la pantalla inicial no ofrecía cómo iniciar sesión.

## [0.3.0] — 2026-12-09

### Añadido
- Gateway HTTP unificado en `127.0.0.1:3080` (`KIT_UI_PORT`) que sirve directamente la app de Uxideoar (`/app`), atiende `/api/kit/*` inyectando `X-Kit-Token` server-side y muestra una pantalla mínima de arranque/recuperación solo mientras Docker inicia o si está detenido.
- Auto-arranque automático del stack Docker al ejecutar `uxideoar-kit open` (o `uxideoar-kit panel`).
- Sección **Motor local** (`/app/motor-local`) integrada en el menú lateral de la app local con las 7 sub-pestañas (Stack, Nube, Diagnóstico, Perfiles, Registros SSE, Respaldos y Ajustes).

### Eliminado
- Panel independiente `uxideoar-kit-frontend` en el puerto `:3081` y su empaquetado standalone separado.

## [0.2.0] — 2026-12-09

### Añadido
- Copias locales adaptadas del producto (`product-backend` y `product-frontend`) con entrada directa a la app y sin login local.
- Volumen multimedia único `/data/media` para renders, assets y respaldos.
- Detección de nivel de hardware, caché local de assets con verificación SHA-256, sincronización con la nube (`cloud-sync`) y vista Cloud en el panel.
- Vínculo con la nube (`cloud-tether`): verificación de sesión viva, validación Ed25519 de Render Leases, vinculación en 1 clic y actualizaciones flexibles.

### Corregido
- `.gitignore`: anclados `/logs/` y `/backups/` a la raíz para que las vistas `src/app/{logs,backups}` y `src/modules/{logs,backups}` del panel queden versionadas y se incluyan en los builds de CI.
- Limpieza de archivos innecesarios para build en `product-backend/` y `product-frontend/`.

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
