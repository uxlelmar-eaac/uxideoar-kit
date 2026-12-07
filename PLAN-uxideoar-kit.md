# Plan Maestro de Implementación — Uxideoar Kit (`uxideoar-kit`)

Documento técnico y operativo completo para construir **`uxideoar-kit`**: el producto instalable y panel de control local multiplataforma (**Windows, Linux y macOS**) para **Uxideoar**.

> **Estado:** Especificación cerrada y lista para ejecución secuencial.  
> **Audiencia:** Cualquier agente o desarrollador (incluso sin contexto previo) debe poder ejecutar este plan fase por fase sin adivinar arquitectura, nombres, rutas, puertos, contratos ni reglas de seguridad.

---

## 0. Reglas obligatorias para el agente ejecutor

Lee y cumple estas reglas antes de escribir una sola línea de código:

1. **Orden estricto:** Ejecuta las fases en orden (`Fase 0 → Fase 1 → Fase 2 → Fase 3 → Fase 4 → Fase 5 → Fase 6 → Fase 7`). **No** empieces una fase si el *Gate de salida* de la fase anterior no devuelve código `0`.
2. **Todo en TypeScript estricto:** Toda la lógica del Kit (CLI, API local, panel web, generador de `.env`, `doctor`, `backup`/`restore`, `reset-data`, empaquetado) se escribe en **TypeScript** (`"strict": true`, Node `24.x`, `pnpm@12.4.2`). **Prohibido** añadir scripts `.sh`, `.bat`, `.ps1` o `.py` para la lógica del Kit (salvo los archivos existentes en los repos hermanos).
3. **Estructura espejo de los repos existentes:**
   - `uxideoar-kit-backend/` replica la arquitectura, tooling y convenciones de `../uxideoar-backend` (NestJS 11, Zod 4, Jest, ESLint 9 flat config + Prettier, capas `domain / application / infrastructure / presentation / contracts`).
   - `uxideoar-kit-frontend/` replica la arquitectura, tooling y convenciones de `../uxideoar-frontend` (Next.js 15 App Router `output: 'standalone'`, React 19, TanStack Query 5, Zod, CSS Modules con tokens semánticos, Stylelint estricto, ESLint con `NO_INLINE_COLOR` y `NO_RAW_CONTROLS`, Vitest + Testing Library).
   - **No** instales ni inicialices Uxyngraphar dentro de `uxideoar-kit/`. En los repos hermanos (`uxideoar-backend` y `uxideoar-frontend`, Fase 0), respeta sus archivos `AGENTES.md` y no toques archivos de núcleo de solo lectura.
4. **Límites de calidad de código:**
   - Máximo **350 líneas por archivo de código**. Si un archivo crece más, divídelo en módulos cohesivos con nombres relacionales.
   - **Idioma:** código, nombres de archivos, rutas internas, identificadores, DTOs y mensajes de commit (`feat(scope): ...`) en **inglés y ASCII**. Textos visibles al usuario (UI, mensajes CLI, docs) en **español**.
   - **Cero secretos en Git:** nunca commitees `.env`, contraseñas, llaves ni tokens reales. En `.env.kit.example` usa solo placeholders `<PLACEHOLDER_...>`.
   - **Seguridad en subprocesos:** invoca `docker` y cualquier comando externo **siempre** con `child_process.spawn` / `execFile` pasando un arreglo de argumentos y `shell: false`. Prohibido interpolar strings en `exec(...)`.
5. **Limpieza de procesos:** si levantas servidores o contenedores durante una prueba, detén esos procesos al terminar la verificación.

---

## 1. Decisiones arquitectónicas congeladas (cerradas)

Todas las decisiones abiertas del borrador inicial quedan resueltas así:

| Eje | Decisión cerrada |
| --- | --- |
| **Motor de ejecución** | **Docker Engine / Docker Desktop + Compose v2** obligatorio como único prerequisito en el equipo del usuario final. |
| **Forma del Kit v1** | **Panel web local + CLI propios en TypeScript** dentro de `uxideoar-kit/`: `uxideoar-kit-backend` (CLI + API local NestJS TS) y `uxideoar-kit-frontend` (UI local Next.js TS). |
| **Repos hermanos** | Se aplican **parches mínimos y exactos** en `uxideoar-backend` y `uxideoar-frontend` (Fase 0) para soportar HTTP local seguro (`127.0.0.1`), persistencia de avatares y consistencia del sidecar `matte`. |
| **Imágenes Docker** | **Modo híbrido:** en desarrollo local se construye contra `../uxideoar-backend` y `../uxideoar-frontend` vía `compose.kit.local.yml`; para usuarios finales CI publica en **GHCR** (`ghcr.io/uxlelmar-eaac/uxideoar-*`). |
| **Arquitecturas v1** | Multi-arch **`linux/amd64` + `linux/arm64`** (incluye Apple Silicon) para `backend`, `frontend`, `manim`, `matte`, `voice-clone` y `postgres:17-bookworm`. **`motion`** y **`gpu`** se publican solo `linux/amd64` (ver §3.3). |
| **Usuario inicial (ROOT)** | En el primer `start`, el Kit genera automáticamente una contraseña fuerte aleatoria para `SUR_SEED_PASSWORD` (correo por defecto `admin@uxideoar.local`), la guarda en `~/.uxideoar-kit/.env` (permisos `0600`) y la muestra **una sola vez** en CLI/UI. `AUTH_REGISTRATION_ENABLED=false`. |
| **Exposición de red** | Solo `127.0.0.1` por defecto. Jamás se expone a `0.0.0.0` ni LAN salvo activación explícita del usuario en Configuración. |
| **Persistencia de datos** | **Volúmenes nombrados de Docker** (`uxideoar-kit-*`) para Postgres, media y modelos (evita errores de permisos UID/GID en Linux, corrupción NTFS en Windows y lentitud I/O en macOS). En el host (`~/.uxideoar-kit/` o `%APPDATA%\UxideoarKit\`) viven `.env`, `kit.config.json`, `compose.kit.yml`, `logs/` y `backups/`. |
| **Cáscara desktop (Tauri/Electron)** | Fuera de v1 (diferida a v2). En v1 `uxideoar-kit panel` abre el navegador del sistema contra la UI local del Kit. |

---

## 2. Mapa de arquitectura y puertos

```mermaid
flowchart LR
  User["Usuario (Navegador / Terminal)"]
  CLI["CLI: uxideoar-kit (TS)"]
  KitUI["uxideoar-kit-frontend\n127.0.0.1:3081 (Next.js)"]
  KitAPI["uxideoar-kit-backend\n127.0.0.1:4080 (NestJS)"]
  HostDir["~/.uxideoar-kit/\n.env, config, backups, logs"]
  Docker["Docker Engine / Compose v2"]

  subgraph DockerNet["Red interna: uxideoar-kit-net"]
    ProdUI["frontend (Next.js standalone)\n127.0.0.1:3080 -> :3005"]
    ProdAPI["backend (NestJS + ffmpeg + edge-tts)\n:4005 (solo red interna)"]
    DB["db (postgres:17-bookworm)\n:5432 (solo red interna)"]
    Sidecars["Perfiles opt-in:\nworker | motion:4100 | manim:4200\ngpu:4300 | voice-clone:4400 | matte:4410"]
  end

  User --> CLI
  User --> KitUI
  User --> ProdUI
  CLI --> KitAPI
  KitUI -- "/kit-api/* + X-Kit-Token" --> KitAPI
  KitAPI --> HostDir
  KitAPI -- "spawn('docker', ...)" --> Docker
  Docker --> DockerNet
  ProdUI -- "rewrite /auth/* y /backend/*" --> ProdAPI
  ProdAPI --> DB
  ProdAPI -.-> Sidecars
```

### Tabla de puertos reservados (sin colisiones)

| Componente | Bind en host | Puerto interno | Configurable vía | Notas |
| --- | --- | --- | --- | --- |
| **Uxideoar UI (producto)** | `127.0.0.1:3080` | `3005` | `KIT_UI_PORT` | Reescribe `/auth/*` y `/backend/*` → `http://backend:4005` |
| **Uxideoar API (producto)** | *(no expuesto)* | `4005` | *(solo perfil `debug`: `127.0.0.1:4005`)* | Accesible desde `frontend` vía DNS interno |
| **PostgreSQL** | *(no expuesto)* | `5432` | *(nunca en v1)* | Solo red `uxideoar-kit-net` |
| **Kit Control API** | `127.0.0.1:4080` | `4080` | `KIT_API_PORT` | Protegida con `X-Kit-Token` |
| **Kit Control UI** | `127.0.0.1:3081` | `3081` | `KIT_PANEL_PORT` | Proxy server-side `/kit-api/*` → `Kit Control API` |
| **Sidecars opcionales** | *(no expuestos)* | `4100/4200/4300/4400/4410` | *(solo red interna)* | Requieren token ≥24 chars si el perfil está activo |

---

## 3. Referencia técnica real de `uxideoar-backend` y `uxideoar-frontend`

Estos hechos fueron verificados directamente en el código fuente y **son obligatorios** para no introducir regresiones:

### 3.1 Validaciones estrictas del backend (`../uxideoar-backend`)

- `src/common/config/env.validation.ts`:
  - `JWT_SECRET` y `JWT_REFRESH_SECRET`: obligatorias, `>= 32` caracteres, **deben ser distintas**, y rechazan los placeholders de `.env.example`.
  - `AI_SECRET_KEY`: obligatoria en `NODE_ENV=production`, `>= 32` caracteres, rechaza placeholder. **Regla crítica:** nunca regenerarla en `update` ni `reset-data` si ya existe, o las llaves de IA guardadas dejan de poder descifrarse.
  - `SUR_SEED_EMAIL`: email válido.
  - `SUR_SEED_PASSWORD`: obligatoria, rechaza `ChangeMe1!Aa` y debe cumplir la regex de `src/modules/seeds/domain/root-seed.rules.ts`:
    ```regex
    ^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[!@#$%^&*()_+\-=[\]{};':"\\|,.<>/?]).{8,}$
    ```
  - `DATABASE_URL`: obligatoria, formato `postgresql://USER:PASSWORD@db:5432/DB?schema=public&connect_timeout=10` (en Docker el host es siempre `db`, nunca `localhost`).
  - `TRUST_PROXY`: en la imagen Docker viene en `"loopback, uniquelocal"` (mantener).
- `src/common/config/sidecar-env.rules.ts`:
  - En `NODE_ENV=production`, si alguna `*_URL` está definida, su `*_TOKEN` **debe tener ≥24 caracteres** y no empezar/terminar con `<...>`.
  - Pares existentes + `matte` (a agregar en Fase 0):
    - `MOTION_RENDERER_URL=http://motion:4100` ↔ `MOTION_RENDERER_TOKEN` (el contenedor `motion` lee `MOTION_TOKEN`)
    - `MANIM_RENDERER_URL=http://manim:4200` ↔ `MANIM_RENDERER_TOKEN` (el contenedor `manim` lee `MANIM_TOKEN`)
    - `GPU_WORKER_URL=http://gpu:4300` ↔ `GPU_WORKER_TOKEN` (el contenedor `gpu` lee `GPU_TOKEN`)
    - `VOICE_CLONE_URL=http://voice-clone:4400` ↔ `VOICE_CLONE_TOKEN` (el contenedor `voice-clone` lee `VOICE_CLONE_TOKEN`)
    - `MATTE_URL=http://matte:4410` ↔ `MATTE_TOKEN` (el contenedor `matte` lee `MATTE_TOKEN`)
- Salud (`GET /health` en `src/modules/health/contracts/health.dto.ts`):
  - Devuelve HTTP `200` (`status: "ok"`) o `503` (`status: "degraded"`), con `database: boolean`, `render: { ffmpeg, ffprobe, edgeTts }`, `sidecars`, `checkedAt`, `durationMs`.
- Panel de preparación ROOT (`src/modules/root/domain/preparation-checks.ts`):
  - Comprueba: Node 24, `ffmpeg`, `ffprobe`, `edgeTts`, `python3`, `openssl`, `unzip`, fuente DejaVu, Postgres + 0 migraciones pendientes, vars `DATABASE_URL`, `JWT_SECRET`, `JWT_REFRESH_SECRET`, `SUR_SEED_EMAIL`, `SUR_SEED_PASSWORD`, `AI_SECRET_KEY`, `ALLOWED_ORIGINS`, `FRONTEND_URL`, `PUBLIC_URL`, y escritura en los 4 directorios: `RENDER_WORKSPACE_DIR`, `ASSETS_DIR`, `STUDIO_STORAGE_DIR`, `AVATARS_STORAGE_DIR`.
  - **Objetivo del Kit:** tras `uxideoar-kit start`, todos los checks `required` y `recommended` deben aparecer en `ok`.

### 3.2 Realidad de build del frontend (`../uxideoar-frontend`)

- `Dockerfile` usa `output: 'standalone'` (`node server.js`, puerto interno `3005`, `HOSTNAME=0.0.0.0`, usuario `nextjs:1001`).
- **Todas las variables `NEXT_PUBLIC_*` se incrustan en tiempo de build** (`build.args`), NO en runtime:
  - Para la imagen del Kit se construye con:
    - `NEXT_PUBLIC_URL_BACK=http://backend:4005`
    - `NEXT_PUBLIC_SITE_NAME=Uxideoar`
    - `NEXT_PUBLIC_SITE_URL=http://127.0.0.1:3080`
    - `NEXT_PUBLIC_SITE_LOCALE=es-MX`
    - `NEXT_PUBLIC_ALLOW_INDEXING=false`
    - `NEXT_PUBLIC_DISABLE_PWA=true` (evita que un Service Worker cachee assets locales en actualizaciones del Kit)
    - `NEXT_PUBLIC_LOCAL_HTTP_MODE=true` (añadida en Fase 0)
- `next.config.ts` reescribe `/auth/:path*` → `${backendOrigin}/auth/:path*` y `/backend/:path*` → `${backendOrigin}/:path*` con `proxyTimeout: 600_000` (10 min para llamadas IA). Por eso el navegador solo habla con `127.0.0.1:<KIT_UI_PORT>`.

### 3.3 Caveat multi-arquitectura (`amd64` vs `arm64`)

- `uxideoar-backend/sidecars/motion/Dockerfile` descarga `Rhubarb-Lip-Sync-1.14.0-Linux.zip`, que contiene un binario **x86_64 únicamente**.
- `uxideoar-backend/sidecars/gpu/Dockerfile` usa `nvidia/cuda:12.4.1-cudnn-runtime-ubuntu22.04` (**Linux x86_64 + NVIDIA únicamente**).
- Por ello:
  - CI construye `linux/amd64,linux/arm64` para `uxideoar-backend`, `uxideoar-frontend`, `uxideoar-manim`, `uxideoar-matte` y `uxideoar-voice-clone`.
  - CI construye `linux/amd64` solamente para `uxideoar-motion` y `uxideoar-gpu`. En `compose.kit.yml`, ambos servicios declaran `platform: linux/amd64` (Docker Desktop en Apple Silicon ejecuta `motion` vía Rosetta/emulación; `gpu` se bloquea en `doctor` si el host no es Linux con NVIDIA Container Toolkit).

---

## 4. Estructura exacta del repositorio `uxideoar-kit/`

```text
uxideoar-kit/
├── package.json                       # Workspace root (scripts agregados, pnpm@12.4.2, engines node>=24)
├── pnpm-workspace.yaml                # packages: ['uxideoar-kit-backend', 'uxideoar-kit-frontend']
├── .gitignore
├── .prettierrc
├── .prettierignore
├── README.md                          # Guía rápida de instalación y comandos
├── PLAN-uxideoar-kit.md               # Este documento
├── compose.kit.yml                    # Stack autocontenido (imágenes GHCR por defecto)
├── compose.kit.local.yml              # Override dev: build contra ../uxideoar-backend y ../uxideoar-frontend
├── .env.kit.example                   # Plantilla sin secretos (documenta 100% de variables)
├── docs/
│   ├── INSTALAR.md                    # Guía paso a paso Win / macOS / Linux
│   └── ARQUITECTURA.md                # Diagrama, volúmenes, puertos, seguridad local
├── scripts/
│   ├── package-release.ts             # Empaquetado multi-OS en TS (ejecutado con tsx)
│   └── smoke-e2e.ts                   # Smoke test automatizado completo en TS
├── .github/
│   └── workflows/
│       ├── kit-ci.yml                 # Lint + typecheck + test + build de backend y frontend del Kit
│       └── kit-release.yml            # Build/push multi-arch GHCR + artefactos Win/Mac/Linux + smoke E2E
├── uxideoar-kit-backend/              # NestJS 11 + CLI TS (espejo de ../uxideoar-backend)
│   ├── package.json
│   ├── tsconfig.json
│   ├── tsconfig.build.json
│   ├── nest-cli.json
│   ├── eslint.config.mjs
│   ├── .prettierrc
│   └── src/
│       ├── main.ts                    # Servidor HTTP local 127.0.0.1:4080
│       ├── cli.ts                     # Binario CLI `uxideoar-kit` (reutiliza casos de uso)
│       ├── app.module.ts
│       ├── common/
│       │   ├── config/
│       │   │   ├── kit-paths.ts       # ~/.uxideoar-kit (Linux/Mac) y %APPDATA%\UxideoarKit (Win)
│       │   │   ├── kit-env.schema.ts  # Esquema Zod de .env del Kit
│       │   │   └── kit-config.store.ts# Persistencia atómica de kit.config.json y .env (0600)
│       │   ├── domain/
│       │   │   ├── kit-profiles.ts    # Catálogo tipado: core, worker, voz, motion, manim, avatares, gpu
│       │   │   ├── secret-generator.ts# CSPRNG para JWT, AI_SECRET_KEY, PG, ROOT password y tokens
│       │   │   └── kit-errors.ts      # Errores tipados con códigos de salida CLI (1, 2, 3)
│       │   ├── infrastructure/
│       │   │   ├── docker-cli.port.ts # Interfaz inyectable para pruebas sin Docker real
│       │   │   ├── docker-cli.adapter.ts # spawn('docker', ...) con shell:false y streaming
│       │   │   ├── port-probe.adapter.ts # Comprobación TCP 127.0.0.1:<port>
│       │   │   ├── disk-probe.adapter.ts # statfs() para espacio libre en disco
│       │   │   ├── browser-open.adapter.ts # xdg-open / open / cmd start (sin shell injection)
│       │   │   └── process-lock.adapter.ts # Lockfile para evitar operaciones concurrentes
│       │   └── security/
│       │       └── kit-token.guard.ts # Verifica X-Kit-Token (const-time timingSafeEqual)
│       └── modules/
│           ├── health/                # GET /health
│           ├── doctor/                # domain / application / presentation / contracts
│           ├── config/                # domain / application / presentation / contracts
│           ├── stack/                 # start, stop, restart, status, update, logs (SSE)
│           ├── backup/                # create, list, restore (pg_dump + tar + SHA256SUMS en TS)
│           ├── reset/                 # reset-data seguro (preserva migraciones y subtitle_styles sistema)
│           └── uninstall/             # stop, down, --purge-data, --purge-images
└── uxideoar-kit-frontend/             # Next.js 15 standalone + React 19 (espejo de ../uxideoar-frontend)
    ├── package.json
    ├── tsconfig.json
    ├── next.config.ts
    ├── eslint.config.mjs
    ├── .stylelintrc.json
    ├── .prettierrc.json
    ├── vitest.config.ts
    ├── vitest.setup.ts
    └── src/
        ├── app/
        │   ├── layout.tsx
        │   ├── globals.css
        │   ├── api/kit/[...path]/route.ts  # Proxy BFF server-side que añade X-Kit-Token
        │   ├── page.tsx               # Dashboard / Inicio
        │   ├── doctor/page.tsx        # Diagnóstico del equipo
        │   ├── profiles/page.tsx      # Perfiles y sidecars
        │   ├── logs/page.tsx          # Visor de logs SSE
        │   ├── backups/page.tsx       # Respaldos y restauración
        │   └── settings/page.tsx      # Configuración, Reset y Desinstalación
        ├── common/
        │   ├── api/
        │   │   ├── HttpClient.ts
        │   │   ├── ApiError.ts
        │   │   └── query-keys.ts
        │   ├── config/
        │   │   └── environment.ts
        │   ├── providers/
        │   │   └── QueryProvider.tsx
        │   ├── styles/
        │   │   └── tokens/
        │   │       └── tokens.css     # Única fuente de colores/escalas (exenta en Stylelint)
        │   └── ui/                    # Primitivos (Button, Card, Badge, StatusBadge, Banner, Switch, Input, Modal, Spinner, Tabs)
        └── modules/
            ├── dashboard/
            ├── doctor/
            ├── profiles/
            ├── logs/
            ├── backups/
            └── settings/
```

---

## 5. Fase 0 — Parches mínimos en `uxideoar-backend` y `uxideoar-frontend`

> **Por qué es prerequisito:** sin estos 5 parches exactos, `uxideoar-frontend` y `uxideoar-backend` en `NODE_ENV=production` fallan sobre `http://127.0.0.1:3080` en Safari/Firefox (cookies `Secure` + `upgrade-insecure-requests`) y pierden avatares al recrear el contenedor. Todos los parches preservan al 100% el comportamiento actual en VPS/producción cuando las nuevas variables no se definen.

### Parche 0.1 — Bandera `COOKIE_SECURE` en `uxideoar-backend`
- **Archivos:**
  - `../uxideoar-backend/src/common/config/env.validation.ts`
  - `../uxideoar-backend/src/modules/auth/presentation/auth.controller.ts`
  - `../uxideoar-backend/.env.example`
- **Cambio exacto:**
  1. En `env.validation.ts`, añadir `COOKIE_SECURE: optionalString` dentro de `envSchema`.
  2. En `auth.controller.ts`, crear helper:
     ```ts
     function isCookieSecure(): boolean {
       const explicit = process.env.COOKIE_SECURE?.trim().toLowerCase();
       if (explicit === 'false' || explicit === '0') return false;
       if (explicit === 'true' || explicit === '1') return true;
       return isProduction();
     }
     ```
     Reemplazar `secure: isProduction()` en `setAccessTokenCookie`, `setRefreshTokenCookie` y `clearAuthCookies` por `isCookieSecure()`.
  3. Documentar `# COOKIE_SECURE=true` en `.env.example` indicando que solo debe ponerse `false` en Kit local HTTP (`127.0.0.1`).
  4. Añadir test unitario en `auth.controller.spec.ts` (o crear test específico para `isCookieSecure`) validando: prod default `true`, prod + `COOKIE_SECURE=false` → `false`, dev default `false`.

### Parche 0.2 — Bandera `LOCAL_HTTP_MODE` (CSP/HSTS) en `uxideoar-backend`
- **Archivos:**
  - `../uxideoar-backend/src/common/config/env.validation.ts`
  - `../uxideoar-backend/src/main.ts`
  - `../uxideoar-backend/.env.example`
- **Cambio exacto:**
  1. En `env.validation.ts`, añadir `LOCAL_HTTP_MODE: optionalString`.
  2. En `main.ts`:
     ```ts
     const isLocalHttpMode = () =>
       process.env.LOCAL_HTTP_MODE?.trim().toLowerCase() === 'true';
     ```
     En `helmet({...})`:
     - `upgradeInsecureRequests: isProduction() && !isLocalHttpMode() ? [] : null`
     - `hsts: isLocalHttpMode() ? false : { maxAge: 60 * 60 * 24 * 365, includeSubDomains: true, preload: true }`
  3. Documentar `# LOCAL_HTTP_MODE=false` en `.env.example`.

### Parche 0.3 — Persistencia de `/data/avatars` y variables de almacenamiento en `uxideoar-backend`
- **Archivos:**
  - `../uxideoar-backend/Dockerfile`
  - `../uxideoar-backend/docker-compose.yml`
  - `../uxideoar-backend/src/common/config/env.validation.ts`
  - `../uxideoar-backend/.env.example`
- **Cambio exacto:**
  1. En `Dockerfile`:
     - Línea 91: incluir `/data/avatars` en `mkdir -p /data/render /data/assets /data/studio /data/agents /data/avatars`.
     - Bloque `ENV` (líneas 99–107): añadir `AVATARS_STORAGE_DIR=/data/avatars`.
  2. En `docker-compose.yml`: añadir volumen `avatars:/data/avatars` en `backend`, `worker` y en la sección `volumes:`.
  3. En `env.validation.ts`: declarar `AVATARS_STORAGE_DIR: optionalString`, `SUBTITLE_FONTS_DIR: optionalString`, `SUBTITLE_FONTS_STORAGE_DIR: optionalString`.
  4. En `.env.example`: documentar `# AVATARS_STORAGE_DIR=/data/avatars` y `# SUBTITLE_FONTS_STORAGE_DIR=/data/assets/subtitle-fonts`.

### Parche 0.4 — Consistencia del sidecar `matte` (`avatares`) en `uxideoar-backend`
- **Archivos:**
  - `../uxideoar-backend/src/common/config/sidecar-env.rules.ts`
  - `../uxideoar-backend/src/modules/health/infrastructure/sidecars.probe.ts`
  - `../uxideoar-backend/src/modules/health/contracts/health.dto.ts`
  - `../uxideoar-backend/.env.example`
- **Cambio exacto:**
  1. Añadir `['MATTE_URL', 'MATTE_TOKEN']` a `SIDECAR_TOKEN_PAIRS` en `sidecar-env.rules.ts` (y actualizar `sidecar-env.rules.spec.ts` si existe).
  2. Añadir `matte` a `SidecarsStatus`, `SIDECAR_ENV` y `status()` en `sidecars.probe.ts` y al DTO `health.dto.ts` (actualizar `sidecars.probe.spec.ts`).
  3. Añadir `MATTE_URL=` y `MATTE_TOKEN=<MATTE_TOKEN>` a `.env.example` junto a `VOICE_CLONE_URL`.

### Parche 0.5 — Bandera `NEXT_PUBLIC_LOCAL_HTTP_MODE` en `uxideoar-frontend`
- **Archivos:**
  - `../uxideoar-frontend/next.config.ts`
  - `../uxideoar-frontend/Dockerfile`
  - `../uxideoar-frontend/.env.example`
- **Cambio exacto:**
  1. En `next.config.ts`:
     ```ts
     const localHttpMode = flag(process.env.NEXT_PUBLIC_LOCAL_HTTP_MODE, false);
     ```
     - En `csp`: reemplazar `...(isProd ? ['upgrade-insecure-requests'] : [])` por `...(isProd && !localHttpMode ? ['upgrade-insecure-requests'] : [])`.
     - En `securityHeaders`: omitir el objeto `Strict-Transport-Security` cuando `localHttpMode` es `true`.
  2. En `Dockerfile` (etapa `builder`): añadir `ARG NEXT_PUBLIC_LOCAL_HTTP_MODE=false` y `ENV NEXT_PUBLIC_LOCAL_HTTP_MODE=$NEXT_PUBLIC_LOCAL_HTTP_MODE`.
  3. Documentar `NEXT_PUBLIC_LOCAL_HTTP_MODE=false` en `.env.example`.

### Gate de salida — Fase 0
Ejecutar y verificar `exit code 0` en ambos repos:
```bash
cd ../uxideoar-backend && pnpm typecheck && pnpm test && pnpm build
cd ../uxideoar-frontend && pnpm lint && pnpm lint:css && pnpm typecheck && pnpm test && pnpm build
```

---

## 6. Fase 1 — Scaffolding del monorepo, `compose.kit.yml` y `.env.kit.example`

### 6.1 Archivos raíz de `uxideoar-kit/`
1. **`pnpm-workspace.yaml`**:
   ```yaml
   packages:
     - 'uxideoar-kit-backend'
     - 'uxideoar-kit-frontend'
   ```
2. **`package.json`** (raíz):
   - `"name": "uxideoar-kit"`, `"private": true`, `"packageManager": "pnpm@12.4.2"`, `"engines": { "node": ">=24" }`.
   - Scripts agregados:
     - `dev:backend`, `dev:frontend`, `build`, `typecheck`, `lint`, `format:check`, `test`, `kit:cli` (`pnpm --filter uxideoar-kit-backend cli --`), `package:release`, `smoke:e2e`.
   - `devDependencies`: `tsx`, `typescript`, `prettier`.
3. **`.gitignore`**: ignorar `node_modules/`, `dist/`, `.next/`, `coverage/`, `.env`, `.env.kit`, `release/`, `*.log`, `.uxideoar-kit/`.
4. **`.prettierrc`**: igual al de `uxideoar-backend` (`semi: true`, `singleQuote: true`, `trailingComma: "all"`, `endOfLine: "lf"`).

### 6.2 Especificación de `.env.kit.example`

Debe declarar y comentar **todas** las variables requeridas por el stack, sin ningún secreto real:

```dotenv
# === KIT METADATA ===
KIT_VERSION=0.1.0
KIT_REGISTRY=ghcr.io/uxlelmar-eaac
KIT_UI_PORT=3080
KIT_BIND_HOST=127.0.0.1
KIT_API_PORT=4080
KIT_PANEL_PORT=3081

# === PRODUCTO: BRANDING Y URLs ===
APP_NAME=Uxideoar
APP_SLUG=uxideoar-kit
PUBLIC_URL=http://127.0.0.1:3080
FRONTEND_URL=http://127.0.0.1:3080
ALLOWED_ORIGINS=http://127.0.0.1:3080,http://localhost:3080

# === MODO HTTP LOCAL (no usar en VPS público con HTTPS) ===
LOCAL_HTTP_MODE=true
COOKIE_SECURE=false
AUTH_REGISTRATION_ENABLED=false
LOG_LEVEL=info

# === POSTGRESQL (generado automáticamente en el primer arranque) ===
POSTGRES_USER=uxideoar
POSTGRES_PASSWORD=<PLACEHOLDER_POSTGRES_PASSWORD>
POSTGRES_DB=uxideoar
DATABASE_URL=postgresql://uxideoar:<PLACEHOLDER_POSTGRES_PASSWORD>@db:5432/uxideoar?schema=public&connect_timeout=10

# === SECRETOS DE SEGURIDAD (generados por CSPRNG >= 32 chars, distintos entre sí) ===
JWT_SECRET=<PLACEHOLDER_JWT_SECRET>
JWT_REFRESH_SECRET=<PLACEHOLDER_JWT_REFRESH_SECRET>
JWT_EXPIRATION=3600s
JWT_REFRESH_EXPIRATION=7d
AI_SECRET_KEY=<PLACEHOLDER_AI_SECRET_KEY>

# === USUARIO ROOT SEMBRADO (generado automáticamente en primer arranque) ===
SUR_SEED_EMAIL=admin@uxideoar.local
SUR_SEED_PASSWORD=<PLACEHOLDER_ROOT_PASSWORD>
SUR_SEED_USERNAME=admin
SUR_SEED_NAME=Administrador

# === RENDER Y LÍMITES LOCALES ===
RUN_MIGRATIONS=true
RENDER_WORKER_ENABLED=true
RENDER_MAX_OPEN_JOBS_PER_USER=3
RENDER_MAX_VIDEO_SECONDS=600
RENDER_RETENTION_DAYS=30
RENDER_STALE_MINUTES=60
VIDEO_AI_MAX_CLIPS=12
RENDER_MOTION_INTERPOLATION=mci
AI_SUBSCRIPTION_AGENTS=all

# === SIDECARS OPCIONALES (se rellenan automáticamente solo al activar cada perfil) ===
MOTION_RENDERER_URL=
MOTION_RENDERER_TOKEN=
MOTION_RENDER_CONCURRENCY=2
MANIM_RENDERER_URL=
MANIM_RENDERER_TOKEN=
MANIM_RENDER_CONCURRENCY=2
VOICE_CLONE_URL=
VOICE_CLONE_TOKEN=
MATTE_URL=
MATTE_TOKEN=
GPU_WORKER_URL=
GPU_WORKER_TOKEN=
GPU_VIDEO_MODEL=wan2.2-ti2v-5b
GPU_AVATAR_MODEL=infinitetalk
GPU_RENDER_CONCURRENCY=1
GPU_DAILY_CLIPS_PER_USER=30
```

### 6.3 Especificación de `compose.kit.yml`

- `name: uxideoar-kit`
- Red única autogestionada (sin `external: true`, **jamás** depender de `rd_proxy`):
  ```yaml
  networks:
    kit-internal:
      driver: bridge
      name: uxideoar-kit-net
  ```
- Volúmenes nombrados (evitan errores UID/GID Linux y NTFS Windows):
  - `kit-pgdata` (`name: uxideoar-kit-pgdata`)
  - `kit-assets` (`name: uxideoar-kit-assets`)
  - `kit-render` (`name: uxideoar-kit-render`)
  - `kit-studio` (`name: uxideoar-kit-studio`)
  - `kit-avatars` (`name: uxideoar-kit-avatars`)
  - `kit-agents` (`name: uxideoar-kit-agents`)
  - `kit-voice-models` (`name: uxideoar-kit-voice-models`)
  - `kit-matte-models` (`name: uxideoar-kit-matte-models`)
  - `kit-gpu-models` (`name: uxideoar-kit-gpu-models`)
- Servicios **core** (sin `profiles:`):
  1. **`db`**: `postgres:17-bookworm`, `security_opt: [no-new-privileges:true]`, `volumes: [kit-pgdata:/var/lib/postgresql/data]`, `healthcheck: pg_isready -U $${POSTGRES_USER} -d $${POSTGRES_DB}`, rotación de logs `10m × 3`.
  2. **`backend`**: `${KIT_REGISTRY:-ghcr.io/uxlelmar-eaac}/uxideoar-backend:${KIT_VERSION:-0.1.0}`, `depends_on: { db: { condition: service_healthy } }`, `security_opt: [no-new-privileges:true]`, monta los 5 volúmenes (`/data/render`, `/data/assets`, `/data/studio`, `/data/avatars`, `/data/agents`), carga `env_file` (`${KIT_ENV_FILE:-.env}`), fija `NODE_ENV=production`, `PORT=4005`, `AVATARS_STORAGE_DIR=/data/avatars`, `SUBTITLE_FONTS_STORAGE_DIR=/data/assets/subtitle-fonts`, `healthcheck: ['./healthcheck.sh']`, rotación de logs `10m × 5`.
  3. **`frontend`**: `${KIT_REGISTRY:-ghcr.io/uxlelmar-eaac}/uxideoar-frontend:${KIT_VERSION:-0.1.0}`, `depends_on: { backend: { condition: service_healthy } }`, `security_opt: [no-new-privileges:true]`, `ports: ["${KIT_BIND_HOST:-127.0.0.1}:${KIT_UI_PORT:-3080}:3005"]`, `environment: [PORT=3005, HOSTNAME=0.0.0.0]`, `healthcheck: wget --no-verbose --tries=1 --spider http://127.0.0.1:3005/login || exit 1`, rotación de logs `10m × 3`.
- Servicios **opcionales por perfil**:
  - `worker` (`profiles: ['worker']`): misma imagen que `backend`, `RUN_MIGRATIONS=false`, `RENDER_WORKER_ENABLED=true`, mismos 5 volúmenes.
  - `motion` (`profiles: ['motion']`): `platform: linux/amd64`, imagen `${KIT_REGISTRY}/uxideoar-motion:${KIT_VERSION}`, `read_only: true`, `tmpfs: [/tmp:size=2g]`, `MOTION_TOKEN=${MOTION_RENDERER_TOKEN}`.
  - `manim` (`profiles: ['manim']`): imagen `${KIT_REGISTRY}/uxideoar-manim:${KIT_VERSION}`, `tmpfs: [/tmp:size=2g]`, `MANIM_TOKEN=${MANIM_RENDERER_TOKEN}`.
  - `voice-clone` (`profiles: ['voz']`): imagen `${KIT_REGISTRY}/uxideoar-voice-clone:${KIT_VERSION}`, `volumes: [kit-voice-models:/models]`, `VOICE_CLONE_TOKEN=${VOICE_CLONE_TOKEN}`.
  - `matte` (`profiles: ['avatares']`): imagen `${KIT_REGISTRY}/uxideoar-matte:${KIT_VERSION}`, `volumes: [kit-matte-models:/models]`, `MATTE_TOKEN=${MATTE_TOKEN}`.
  - `gpu` (`profiles: ['gpu']`): `platform: linux/amd64`, imagen `${KIT_REGISTRY}/uxideoar-gpu:${KIT_VERSION}`, `volumes: [kit-gpu-models:/models]`, `GPU_TOKEN=${GPU_WORKER_TOKEN}`, reserva de dispositivo `nvidia`.

### 6.4 Especificación de `compose.kit.local.yml`
Override para desarrollo local (`docker compose -f compose.kit.yml -f compose.kit.local.yml up -d --build`):
- Añade `build:` a `backend` (`context: ../uxideoar-backend`), `frontend` (`context: ../uxideoar-frontend`, con `args`: `PORT=3005`, `NEXT_PUBLIC_URL_BACK=http://backend:4005`, `NEXT_PUBLIC_SITE_NAME=Uxideoar`, `NEXT_PUBLIC_SITE_URL=http://127.0.0.1:${KIT_UI_PORT:-3080}`, `NEXT_PUBLIC_SITE_LOCALE=es-MX`, `NEXT_PUBLIC_ALLOW_INDEXING=false`, `NEXT_PUBLIC_DISABLE_PWA=true`, `NEXT_PUBLIC_LOCAL_HTTP_MODE=true`), y cada sidecar (`context: ../uxideoar-backend/sidecars/<nombre>`).

### Gate de salida — Fase 1
```bash
docker compose -f compose.kit.yml --env-file .env.kit.example config --quiet
docker compose -f compose.kit.yml -f compose.kit.local.yml --env-file .env.kit.example config --quiet
```

---

## 7. Fase 2 — `uxideoar-kit-backend`: núcleo, `config` y `doctor`

### 7.1 Configuración del paquete `uxideoar-kit-backend/`
- `package.json`: NestJS 11 (`@nestjs/common`, `@nestjs/core`, `@nestjs/platform-express`), `helmet`, `zod` (`^4.x`), `commander` (para parseo limpio del CLI en `src/cli.ts`), `jest` + `ts-jest`, `eslint` 9 + `typescript-eslint`, `prettier`, `typescript` `^5.9`.
- Scripts obligatorios: `build`, `dev`, `start`, `cli`, `typecheck`, `lint`, `lint:ci`, `format:check`, `test`, `test:cov`.
- `tsconfig.json` y `eslint.config.mjs`: copiar exactamente la severidad de `../uxideoar-backend` (`strict: true`, `@typescript-eslint/no-floating-promises: 'error'`, `prettier/prettier: 'error'`).

### 7.2 Rutas multiplataforma (`src/common/config/kit-paths.ts`)
- Variable de override para pruebas/CI: `UXIDEOAR_KIT_HOME`.
- Defaults por plataforma (`process.platform`):
  - `win32`: `path.join(process.env.APPDATA || path.join(os.homedir(), 'AppData', 'Roaming'), 'UxideoarKit')`
  - `linux` / `darwin`: `path.join(os.homedir(), '.uxideoar-kit')`
- Estructura creada bajo `kitHome`:
  - `envFile`: `<kitHome>/.env` (permisos `0o600` en POSIX)
  - `configFile`: `<kitHome>/kit.config.json` (preferencias no secretas: `uiPort`, `bindHost`, `activeProfiles`, `localBuild`, `version`)
  - `backupsDir`: `<kitHome>/backups`
  - `logsDir`: `<kitHome>/logs`
  - `lockFile`: `<kitHome>/.operation.lock`

### 7.3 Generador de secretos y `.env` (`src/common/domain/secret-generator.ts` y `modules/config/`)
- **Generación CSPRNG (`node:crypto`):**
  - `generateHexSecret(bytes = 32)` → 64 chars hex (para `JWT_SECRET`, `JWT_REFRESH_SECRET`, `AI_SECRET_KEY`, `POSTGRES_PASSWORD`). Garantizar `JWT_SECRET !== JWT_REFRESH_SECRET`.
  - `generateSidecarToken()` → `randomBytes(24).toString('hex')` (48 chars hex, cumple `>= 24`).
  - `generateStrongRootPassword()` → 20 chars que garantizan al menos 1 minúscula, 1 mayúscula, 1 dígito y 1 símbolo del conjunto aceptado por `isStrongRootSeedPassword` (`!@#$%^&*_-+=`), mezclados con Fisher-Yates usando `randomInt`. Validar el resultado contra la regex exacta de `root-seed.rules.ts`.
- **Idempotencia estricta (`EnsureKitEnvUseCase`):**
  - Si `<kitHome>/.env` **no existe**: crea el directorio, genera todos los secretos, escribe de forma atómica (`.env.tmp` → `rename`, modo `0o600`), devuelve `{ created: true, initialRootCredentials: { email, password } }`.
  - Si `<kitHome>/.env` **ya existe**: **NUNCA** sobreescribe `AI_SECRET_KEY`, `JWT_SECRET`, `JWT_REFRESH_SECRET`, `POSTGRES_PASSWORD` ni `SUR_SEED_PASSWORD`. Solo sincroniza:
    - `KIT_UI_PORT`, `KIT_BIND_HOST`, `PUBLIC_URL`, `FRONTEND_URL`, `ALLOWED_ORIGINS`.
    - Para cada perfil de sidecar activo, asegura su `*_URL` interna (`http://motion:4100`, etc.) y genera su `*_TOKEN` solo si estaba vacío; para perfiles desactivados, deja `*_URL=` vacío (para que `env.validation.ts` y `preparation-checks.ts` lo marquen `off` y no `warning`).
  - Devuelve `{ created: false }` (sin exponer secretos).
- **Redacción obligatoria:** `GET /config` **nunca** devuelve contraseñas, `JWT_*`, `AI_SECRET_KEY` ni `*_TOKEN`; devuelve únicamente banderas booleanas (`hasSecrets: true`) + configuración pública.

### 7.4 Módulo `doctor` (`src/modules/doctor/`)
- Reglas puras en `domain/doctor-rules.ts` (sin I/O, 100% testeables con Jest):
  - Checks ejecutados:
    1. `docker_cli`: `docker --version` responde `0`.
    2. `docker_daemon`: `docker info --format '{{.ServerVersion}}'` responde `0`.
    3. `docker_compose`: `docker compose version --short` responde `>= 2.20.0`.
    4. `host_arch`: detecta `process.arch` (`x64`/`arm64`) e informa compatibilidad de perfiles (`motion` emulado en `arm64`, `gpu` solo Linux `x64`).
    5. `ui_port`: puerto `KIT_UI_PORT` libre (o ya ocupado por el propio contenedor `uxideoar-kit-frontend`).
    6. `disk_space`: libre en `kitHome` (`>= 10 GB` → `ok`, `4–10 GB` → `warning`, `< 4 GB` → `error`).
    7. `env_file`: existe y pasa `kitEnvSchema` (en primer arranque reporta `warning` con mensaje "Se generará automáticamente al iniciar").
    8. `gpu_nvidia` (opcional): solo `warning`/`off` salvo que el perfil `gpu` esté activo, en cuyo caso exige Linux + `nvidia-smi` + runtime `nvidia` en `docker info`.
- Cada check retorna `{ id, label, status: 'ok' | 'warning' | 'error' | 'off', required: boolean, detail: string, remediation?: string }`.
- `ready: boolean` es `true` solo si ningún check con `required: true` está en `error`.

### Gate de salida — Fase 2
```bash
cd uxideoar-kit-backend && pnpm typecheck && pnpm lint:ci && pnpm test
```
*(Pruebas mínimas obligatorias: `secret-generator.spec.ts`, `kit-paths.spec.ts`, `ensure-kit-env.use-case.spec.ts`, `doctor-rules.spec.ts`.)*

---

## 8. Fase 3 — `uxideoar-kit-backend`: `stack`, `logs`, `backup`, `reset`, `uninstall`, API y CLI

### 8.1 Seguridad local de la API (`src/main.ts` y `src/common/security/kit-token.guard.ts`)
- Escucha **exclusivamente** en `127.0.0.1:${KIT_API_PORT:-4080}`.
- Token de sesión local:
  - Lee `KIT_SESSION_TOKEN` de `process.env` (si no existe, genera 32 bytes hex y lo escribe en `<kitHome>/.session-token` con modo `0o600`, borrándolo en `SIGINT`/`SIGTERM`).
  - `KitTokenGuard` global exige cabecera `X-Kit-Token` comparada con `crypto.timingSafeEqual` en **todas** las rutas excepto `GET /health`.
- CORS: solo `http://127.0.0.1:${KIT_PANEL_PORT}` y `http://localhost:${KIT_PANEL_PORT}`.
- `helmet()` sin `upgradeInsecureRequests` ni HSTS (es tráfico loopback HTTP).

### 8.2 Contratos HTTP exactos (`uxideoar-kit-backend`)

| Método y Ruta | Body / Query | Respuesta `200/201` | Notas |
| --- | --- | --- | --- |
| `GET /health` | — | `{ status: 'ok', version, uptimeSec }` | Pública (sin token) |
| `GET /doctor` | — | `DoctorReportDto` (`ready`, `checks[]`, `checkedAt`) | — |
| `GET /status` | — | `{ running, uiUrl, containers[], backendHealth, activeProfiles, version }` | Consulta `docker compose ps --format json` + `GET http://127.0.0.1:<uiPort>/backend/health` |
| `GET /config` | — | `{ kitHome, uiPort, bindHost, activeProfiles, localBuild, initialized }` | Cero secretos |
| `PATCH /config` | `{ uiPort?, bindHost?, activeProfiles?, localBuild? }` | `ConfigDto` | Valida puerto `1024–65535`, perfiles válidos; actualiza `kit.config.json` y `.env` |
| `POST /stack/start` | `{ profiles?, localBuild? }` | `{ uiUrl, startedAt, initialRootCredentials?: { email, password } }` | Usa lock; espera `db`, `backend` y `frontend` healthy (timeout 180s) |
| `POST /stack/stop` | — | `{ stoppedAt }` | `docker compose stop` |
| `POST /stack/restart` | — | `{ restartedAt, uiUrl }` | `stop` + `start` |
| `POST /stack/update` | `{ profiles? }` | `{ updatedAt, pulledImages[] }` | `docker compose pull` + `up -d` (aplica migraciones al arrancar `backend`) |
| `GET /logs/stream` | `?service=all\|backend\|frontend\|db\|...&tail=200` | `text/event-stream` (`data: {"service","line","ts"}`) | Cierra subproceso `docker compose logs -f` al desconectar el cliente |
| `GET /backups` | — | `{ backups: BackupSummaryDto[] }` | Lista carpetas en `<kitHome>/backups` con fecha, tamaño y `hasChecksums` |
| `POST /backups` | `{ includeRenders?: boolean }` | `BackupSummaryDto` | Ver §8.3 |
| `POST /backups/:id/restore` | `{ confirm: true }` | `{ restoredId, restoredAt }` | Valida `id` (`/^\d{8}T\d{6}Z$/`), SHA256SUMS, detiene app, restaura, re-arranca |
| `POST /reset-data` | `{ confirmPhrase: 'BORRAR DATOS', keepRootUser?: boolean }` | `{ resetAt, keptRootUser }` | Ver §8.4 |
| `POST /uninstall` | `{ confirmPhrase: 'DESINSTALAR', purgeData?: boolean, purgeImages?: boolean }` | `{ uninstalledAt, purgedData, purgedImages }` | Ver §8.5 |

### 8.3 `backup` y `restore` en TypeScript puro (portado de `ops/backup.sh` y `ops/restore.sh`)
- **`CreateBackupUseCase`:**
  1. Verifica que `db` y `backend` existan (si `db` está detenido, falla con error claro pidiendo iniciar el stack o levantar `db`).
  2. Crea `<kitHome>/backups/<YYYYMMDDTHHMMSSZ>/` (modo `0o700`).
  3. **Base de datos:** ejecuta `docker run --rm --network uxideoar-kit-net -e PG_URL=<DATABASE_URL sin ?schema=...> postgres:17-bookworm sh -c 'pg_dump --format=custom --no-owner --no-privileges "$PG_URL"'` capturando stdout directo a `database.dump` y verificando tamaño > 0.
  4. **Volúmenes:** para cada carpeta en `['assets', 'studio', 'avatars', 'agents']` (y `'render'` si `includeRenders: true`):
     - `docker run --rm --volumes-from <backendContainer> -v <backupDir>:/backup postgres:17-bookworm tar -czf /backup/<folder>.tar.gz -C /data <folder>`
  5. **Integridad (100% Node `crypto`):** calcula SHA-256 de cada archivo generado y escribe `SHA256SUMS` (`<hash>  <filename>\n`). Escribe `metadata.json` (`createdAt`, `kitVersion`, `includeRenders`, `files`).
  6. **Aviso importante:** `.env` (con `AI_SECRET_KEY`) **no** se mete dentro del respaldo por seguridad; el resultado y la UI recuerdan al usuario respaldar su `.env` aparte si guarda llaves IA.
- **`RestoreBackupUseCase`:**
  1. Valida formato del `id` (anti path-traversal).
  2. Verifica `SHA256SUMS` en Node `crypto` antes de tocar nada; si falla, aborta sin modificar la instalación.
  3. Detiene `backend`, `worker` y `frontend` (`docker compose stop backend worker frontend`), manteniendo `db` activo.
  4. Restaura DB con `pg_restore --clean --if-exists --no-owner --no-privileges --dbname="$PG_URL"` vía stdin.
  5. Restaura cada `*.tar.gz` existente (`assets`, `studio`, `avatars`, `agents`, opcional `render`) vaciando `/data/<folder>` y descomprimiendo.
  6. Arranca de nuevo el stack y espera healthchecks.

### 8.4 `reset-data` seguro (exacto según `../uxideoar-backend/prisma/schema.prisma`)
- **`ResetDataUseCase`:**
  1. Adquiere lock y detiene `backend`, `worker` y `frontend` (mantiene `db` corriendo).
  2. Ejecuta SQL transaccional vía `docker exec -i <dbContainer> psql -v ON_ERROR_STOP=1 -U <POSTGRES_USER> -d <POSTGRES_DB>`:
     - **Tablas truncadas con `TRUNCATE ... RESTART IDENTITY CASCADE`:**
       `audit_logs`, `render_jobs`, `render_artifacts`, `user_module_grants`, `user_ai_connections`, `user_assets`, `asset_folders`, `user_styles`, `studio_projects`, `research`, `scripts`, `script_versions`, `script_messages`, `audio_tracks`, `storyboards`, `storyboard_versions`, `audio_takes`, `audio_cues`, `audio_track_versions`, `videos`, `video_cuts`, `brand_kits`, `scene_clips`, `research_sources`, `research_messages`, `project_artifacts`, `studio_sessions`, `studio_messages`, `presenters`, `voice_profiles`, `library_folders`, `avatars`, `avatar_shots`, `avatar_overlays`, `subtitle_fonts`, `subtitle_emphasis`, `subtitle_reapply_requests`, `"UserThemeConfig"`, `"UserSidebarConfig"`, `"EmailVerificationCode"`, `"RefreshToken"`.
     - **Tabla `subtitle_styles`:** `DELETE FROM subtitle_styles WHERE "systemKey" IS NULL;` (preserva los estilos de sistema).
     - **Tabla `users`:** si `keepRootUser === true` (default) → `DELETE FROM users WHERE role <> 'ROOT';`; si `keepRootUser === false` → `DELETE FROM users;` (al reiniciar `backend`, `runRootSeed()` recrea ROOT desde `.env`).
     - **NUNCA tocar `_prisma_migrations`.**
  3. Limpia el contenido interno (no el volumen) de `/data/assets`, `/data/render`, `/data/studio`, `/data/avatars`, `/data/agents` mediante un contenedor efímero con `--volumes-from <backendContainer>`.
  4. Reinicia el stack completo (`up -d`) y espera `GET /health` → `200` (`SubtitleBackfillService` re-verifica idempotentemente los estilos de sistema al arrancar).

### 8.5 `uninstall`
- `docker compose down --remove-orphans`.
- Si `purgeData === true`: `docker compose down -v --remove-orphans` (borra volúmenes `uxideoar-kit-*`) + borra `<kitHome>` (respaldos incluidos; requiere confirmación explícita).
- Si `purgeImages === true`: `docker compose down --rmi all --remove-orphans`.

### 8.6 CLI TypeScript (`src/cli.ts`)
- Invoca los **mismos casos de uso** de `application/` (o la API si se usa `panel`), sin duplicar lógica.
- Códigos de salida estandarizados: `0` éxito, `1` error de ejecución, `2` `doctor` falló prerequisito requerido, `3` falta `--yes` / cancelado.
- Comandos obligatorios:
  - `uxideoar-kit panel [--no-open]` — levanta `uxideoar-kit-backend` (`127.0.0.1:4080`) + `uxideoar-kit-frontend` (`127.0.0.1:3081`) con el mismo `KIT_SESSION_TOKEN` en memoria y abre `http://127.0.0.1:3081`. Al recibir `SIGINT`/`SIGTERM` cierra ambos hijos limpiamente.
  - `uxideoar-kit doctor [--json]`
  - `uxideoar-kit start [--profile <p>] [--local-build] [--no-open]`
  - `uxideoar-kit stop`
  - `uxideoar-kit restart`
  - `uxideoar-kit status [--json]`
  - `uxideoar-kit logs [service] [--tail 200] [--no-follow]`
  - `uxideoar-kit update [--profile <p>]`
  - `uxideoar-kit backup [--include-renders]`
  - `uxideoar-kit restore <backup-id> --yes`
  - `uxideoar-kit reset-data --yes [--no-keep-root]`
  - `uxideoar-kit uninstall --yes [--purge-data] [--purge-images]`

### Gate de salida — Fase 3
```bash
cd uxideoar-kit-backend && pnpm typecheck && pnpm lint:ci && pnpm test && pnpm build
```
*(Todas las pruebas de casos de uso corren con un `FakeDockerCliAdapter` in-memory para que `pnpm test` no requiera Docker ni red.)*

---

## 9. Fase 4 — `uxideoar-kit-frontend`: UI local de control del Kit

### 9.1 Configuración espejo de `../uxideoar-frontend`
- Next.js `15.5.x`, React `19.2.x`, `@tanstack/react-query` `^5`, `zod`, `react-icons`, `vitest` + `@testing-library/react` + `jsdom`, `eslint` 9 (incluyendo `NO_INLINE_COLOR` y `NO_RAW_CONTROLS`), `stylelint` con `stylelint-declaration-strict-value` (cero hex/rgb fuera de `src/common/styles/tokens/`).
- `next.config.ts`:
  - `output: 'standalone'`, `reactStrictMode: true`.
  - Cabeceras de seguridad para loopback HTTP (`X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, CSP sin `upgrade-insecure-requests`, sin HSTS).
- **Proxy BFF seguro (`src/app/api/kit/[...path]/route.ts`):**
  - Reenvía peticiones del navegador desde `127.0.0.1:3081/api/kit/*` hacia `http://127.0.0.1:${KIT_API_PORT}/*` añadiendo del lado servidor la cabecera `X-Kit-Token: process.env.KIT_SESSION_TOKEN`.
  - Soporta streaming passthrough (`ReadableStream`) para `GET /api/kit/logs/stream` (SSE).
  - Así el navegador nunca guarda ni expone el `KIT_SESSION_TOKEN` en `localStorage` ni en código cliente.

### 9.2 Diseño visual y primitivos (`src/common/ui/`)
- Definir tokens semánticos claros en `src/common/styles/tokens/tokens.css` (superficies, texto, acento, estados `ok/warning/error/neutral`, radios, espaciados, tipografía, z-index).
- Implementar primitivos reutilizables: `Button`, `Card`, `Badge`, `StatusBadge`, `Banner`, `Switch`, `Input`, `Modal`, `Spinner`, `Tabs` (cada archivo ≤350 líneas, usando CSS Modules y tokens).

### 9.3 Las 6 pantallas obligatorias (textos de UI en español)
1. **Inicio (`/`):**
   - Estado general del stack (`Detenido` / `Iniciando` / `Activo` / `Degradado`).
   - Botón principal **Iniciar Uxideoar** / **Abrir Uxideoar** (abre `http://127.0.0.1:<uiPort>` en pestaña nueva).
   - Controles secundarios: **Detener**, **Reiniciar**, **Actualizar imágenes**.
   - **Modal de primer arranque:** cuando `POST /stack/start` retorna `initialRootCredentials`, muestra correo + contraseña generada con botón «Copiar», aviso explícito de que solo se muestra una vez y ubicación de `.env`.
   - Tarjeta de salud del motor: Base de datos, FFmpeg, FFprobe, Edge-TTS y sidecars activos.
2. **Diagnóstico (`/doctor`):**
   - Ejecuta `GET /doctor`, muestra todos los checks con `StatusBadge`, detalle técnico y acción sugerida (ej. enlace oficial a Docker Desktop si falta). Botón «Volver a comprobar».
3. **Perfiles y Motores (`/profiles`):**
   - Tarjetas con `Switch` para `voz`, `motion`, `manim`, `avatares`, `worker`, `gpu`.
   - Cada tarjeta indica: descripción funcional, consumo estimado de RAM/disco y badge de arquitectura (aviso en `arm64` para `motion`, bloqueo con explicación en `gpu` si no hay NVIDIA en Linux).
   - Botón «Guardar y aplicar» (`PATCH /config` + `POST /stack/start`).
4. **Registros (`/logs`):**
   - Selector de servicio (`Todos`, `backend`, `frontend`, `db`, sidecars activos), conexión `EventSource('/api/kit/logs/stream?...')`, botones Pausar/Reanudar, Limpiar y Copiar.
5. **Respaldos (`/backups`):**
   - Botón «Crear respaldo ahora» + checkbox «Incluir videos renderizados».
   - Tabla de respaldos existentes (ID/fecha, tamaño, estado SHA-256) con botón «Restaurar» y modal de confirmación explicando que reemplaza los datos actuales.
6. **Configuración y Mantenimiento (`/settings`):**
   - Cambio de puerto UI (`KIT_UI_PORT`) y modo de red (loopback `127.0.0.1` vs LAN con advertencia explícita de seguridad).
   - Ruta de datos del Kit (solo lectura con botón copiar).
   - **Zona peligrosa:**
     - «Limpiar datos de producto (`reset-data`)» — modal que exige escribir `BORRAR DATOS` y permite elegir si conservar usuario ROOT.
     - «Desinstalar Kit» — modal que exige escribir `DESINSTALAR` con checkboxes para purgar datos e imágenes.

### Gate de salida — Fase 4
```bash
cd uxideoar-kit-frontend && pnpm lint && pnpm lint:css && pnpm typecheck && pnpm test && pnpm build
```
*(Pruebas mínimas obligatorias en Vitest: `HttpClient.test.ts`, `DashboardPage.test.tsx`, `DoctorPage.test.tsx`, `ResetModal.test.tsx`.)*

---

## 10. Fase 5 — Empaquetado multiplataforma (Win / Linux / macOS) y documentación

### 10.1 Script de empaquetado en TypeScript (`scripts/package-release.ts`)
- Construye `uxideoar-kit-backend` (`dist/`) y `uxideoar-kit-frontend` (`.next/standalone` + `.next/static` + `public/`).
- Genera un paquete autocontenido por SO en `release/`:
  - **Linux (`amd64` y `arm64`):** `uxideoar-kit-<version>-linux-<arch>.tar.gz` (incluye runtime Node 24 embebido o launcher ejecutable + `compose.kit.yml` + `.env.kit.example` + `backend/dist` + `frontend/standalone` + `README.md`).
  - **macOS (`amd64` y `arm64`):** `uxideoar-kit-<version>-darwin-<arch>.tar.gz` (y script de generación de `.app` bundle/launcher doble-clic en macOS; firma/notarización Apple documentada para v1.1).
  - **Windows (`amd64`):** `uxideoar-kit-<version>-win-x64.zip` (incluye `uxideoar-kit.exe` o wrapper de arranque directo con Node embebido que ejecuta `uxideoar-kit panel` sin requerir Node ni pnpm instalados en Windows).
- Emite `SHA256SUMS` de todos los artefactos en `release/`.

### 10.2 Documentación obligatoria
- **`README.md` (raíz de `uxideoar-kit/`):** guía de 1 página (prerequisito Docker, descarga, `uxideoar-kit panel`, comandos CLI, solución de problemas frecuentes).
- **`docs/INSTALAR.md`:** pasos exactos para Windows (Docker Desktop + WSL2), macOS (Docker Desktop Intel y Apple Silicon), Linux (Docker Engine + grupo `docker` sin `sudo`).
- **`docs/ARQUITECTURA.md`:** puertos, volúmenes, seguridad loopback + `X-Kit-Token`, diferencias frente al despliegue VPS (`rd_proxy`).

### Gate de salida — Fase 5
```bash
pnpm typecheck && pnpm lint && pnpm test && pnpm build
pnpm package:release -- --target current
```

---

## 11. Fase 6 — CI/CD en GitHub Actions y Smoke Test E2E

### 11.1 `.github/workflows/kit-ci.yml` (en cada PR y push a `main`)
1. Node 24 + Corepack (`pnpm@12.4.2`) + `pnpm install --frozen-lockfile`.
2. Valida `compose.kit.yml` (`docker compose config --quiet`).
3. Ejecuta `lint`, `lint:css`, `format:check`, `typecheck`, `test` y `build` en ambos paquetes (`uxideoar-kit-backend` y `uxideoar-kit-frontend`).

### 11.2 `.github/workflows/kit-release.yml` (en tag `v*` o `workflow_dispatch`)
1. **Build & Push multi-arch a GHCR (`ghcr.io/uxlelmar-eaac/*`):**
   - `docker/setup-qemu-action` + `docker/setup-buildx-action`.
   - `uxideoar-backend`: `linux/amd64,linux/arm64`
   - `uxideoar-frontend`: `linux/amd64,linux/arm64` con build args exactos del Kit (`NEXT_PUBLIC_URL_BACK=http://backend:4005`, `NEXT_PUBLIC_LOCAL_HTTP_MODE=true`, `NEXT_PUBLIC_DISABLE_PWA=true`, `NEXT_PUBLIC_SITE_URL=http://127.0.0.1:3080`).
   - `uxideoar-manim`, `uxideoar-matte`, `uxideoar-voice-clone`: `linux/amd64,linux/arm64`.
   - `uxideoar-motion`, `uxideoar-gpu`: `linux/amd64`.
   - Etiquetas: `:<version>` y `:latest`.
2. **Empaquetado multi-OS:** matriz `ubuntu-latest`, `macos-14` (`arm64`), `windows-latest` ejecutando `pnpm package:release`.
3. **Smoke Test E2E (`scripts/smoke-e2e.ts`) en `ubuntu-latest`:**
   Flujo automatizado completo contra Docker real:
   1. `doctor --json` → `ready === true`.
   2. `start --no-open` → recibe credenciales ROOT generadas y espera healthchecks.
   3. `GET http://127.0.0.1:3080/login` → HTTP `200`, sin cabecera `Strict-Transport-Security`, CSP sin `upgrade-insecure-requests`.
   4. `GET http://127.0.0.1:3080/backend/health` → HTTP `200`, `database === true`, `render.ffmpeg === true`, `render.ffprobe === true`, `render.edgeTts === true`.
   5. `POST http://127.0.0.1:3080/auth/login` con credenciales ROOT generadas → HTTP `200` y cookie `access_token` **sin** atributo `Secure`.
   6. Comprueba panel de preparación (`GET /backend/root/preparation` con la cookie) → 0 checks `required` en estado `missing`.
   7. Sube una imagen PNG mínima de prueba a `POST /backend/assets` → HTTP `201`.
   8. `backup` → genera carpeta con `database.dump`, `assets.tar.gz`, `studio.tar.gz`, `avatars.tar.gz`, `agents.tar.gz` y `SHA256SUMS` válido.
   9. `reset-data --yes` → verifica que el asset de prueba desapareció, el usuario ROOT sigue pudiendo iniciar sesión y los estilos de subtítulos de sistema siguen presentes.
   10. `restore <id> --yes` → verifica que el asset de prueba reapareció.
   11. `uninstall --yes --purge-data` → verifica limpieza sin contenedores ni volúmenes residuales.

### Gate de salida — Fase 6
Ejecutar `pnpm smoke:e2e -- --local-build` en la máquina Linux de desarrollo con `exit code 0`.

---

## 12. Fase 7 — Criterios de aceptación finales (Checklist de cierre v1)

Marca cada punto solo con evidencia ejecutada:

- [ ] En máquina limpia con Docker (sin Node/pnpm en el host del usuario), el paquete del Kit levanta panel (`:3081`) y producto (`:3080`) y permite login con la contraseña ROOT generada.
- [ ] En HTTP local (`http://127.0.0.1:3080`), el login y el refresh de sesión funcionan sin errores de cookie `Secure` ni de `upgrade-insecure-requests`.
- [ ] Tras `stop` + reinicio del equipo + `start`, persisten usuarios, proyectos, assets, avatares (`/data/avatars`), fuentes de subtítulos, renders y agentes (`/data/agents`).
- [ ] En el panel ROOT de preparación del producto, todos los checks `required` y `recommended` aparecen en `ok`.
- [ ] `backup` + `reset-data` + `restore` pasan end-to-end con verificación SHA-256.
- [ ] Activar un perfil opcional (`voz`, `motion`, `manim`, `avatares`, `worker`) genera automáticamente su token ≥24 chars y conecta el sidecar sin intervención manual.
- [ ] Ningún archivo de código en `uxideoar-kit/` supera 350 líneas; `pnpm typecheck`, `pnpm lint`, `pnpm lint:css`, `pnpm format:check`, `pnpm test` y `pnpm build` pasan con 0 errores.
- [ ] Cero secretos, tokens reales o archivos `.env` trackeados en Git (`git status` y búsqueda de patrones limpios).

---

## 13. Matriz de riesgos y mitigaciones concretas

| Riesgo | Impacto | Mitigación implementada en este plan |
| --- | --- | --- |
| Cookies `Secure` y CSP `upgrade-insecure-requests` bloquean HTTP en Safari/Firefox | Alto | Fase 0 añade `COOKIE_SECURE=false`, `LOCAL_HTTP_MODE=true` y `NEXT_PUBLIC_LOCAL_HTTP_MODE=true` solo para el Kit. |
| Permisos UID/GID en Linux y corrupción Postgres en NTFS Windows con bind mounts | Alto | Todos los datos de contenedores usan volúmenes nombrados `uxideoar-kit-*`; solo `.env`/config/backups/logs viven en el host. |
| Avatares perdidos al recrear contenedor backend | Alto | Parche 0.3 crea `/data/avatars` y fija `AVATARS_STORAGE_DIR=/data/avatars` + volumen `kit-avatars`. |
| Regenerar `AI_SECRET_KEY` rompe llaves IA guardadas | Crítico | `EnsureKitEnvUseCase` nunca sobrescribe secretos ya presentes en `~/.uxideoar-kit/.env`. |
| Sitio web externo ataca `127.0.0.1:4080` vía CSRF / DNS rebinding | Alto | `KitTokenGuard` exige `X-Kit-Token` aleatorio por sesión (inyectado solo server-side en el BFF de Next) + CORS estricto. |
| Rhubarb Lip Sync falla en ARM64 (`motion`) / CUDA no existe en Mac/Win (`gpu`) | Medio | `platform: linux/amd64` en `motion` y `gpu`; `doctor` y UI de `/profiles` advierten o bloquean según plataforma. |
| Conflictos de puertos en máquina del usuario | Medio | `doctor` detecta puertos ocupados; `KIT_UI_PORT`, `KIT_API_PORT` y `KIT_PANEL_PORT` son configurables. |
| Confusión entre Kit local y VPS (`rd_proxy`) | Medio | Compose, volúmenes (`uxideoar-kit-*`), red (`uxideoar-kit-net`) y docs totalmente independientes. |

---

*Última actualización: 2026-12-07 — Plan maestro blindado y verificado contra `uxideoar-backend` y `uxideoar-frontend`.*
