# Arquitectura del Uxideoar Kit

Documento técnico de referencia: mapa de componentes, puertos, volúmenes,
seguridad local y diferencias frente al despliegue VPS hermano.

---

## 1. Vista general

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

Tres procesos TypeScript conviven en el equipo del usuario cuando el panel
está abierto: la **CLI** (`panel`), la **API de control** (NestJS) y el
**panel web** (Next.js). El producto (Uxideoar) vive entero dentro de Docker.

## 2. Puertos

| Componente | Bind en host | Puerto interno | Configurable vía | Notas |
| --- | --- | --- | --- | --- |
| **Uxideoar UI (producto)** | `127.0.0.1:3080` | `3005` | `KIT_UI_PORT` | Reescribe `/auth/*` y `/backend/*` → `http://backend:4005` |
| **Uxideoar API (producto)** | *(no expuesto)* | `4005` | *(solo perfil `debug`: `127.0.0.1:4005`)* | Accesible desde `frontend` vía DNS interno |
| **PostgreSQL** | *(no expuesto)* | `5432` | *(nunca en v1)* | Solo red `uxideoar-kit-net` |
| **Kit Control API** | `127.0.0.1:4080` | `4080` | `KIT_API_PORT` | Protegida con `X-Kit-Token` |
| **Kit Control UI** | `127.0.0.1:3081` | `3081` | `KIT_PANEL_PORT` | Proxy server-side `/kit-api/*` → Kit Control API |
| **Sidecars opcionales** | *(no expuestos)* | `4100/4200/4300/4400/4410` | *(solo red interna)* | Requieren token ≥24 chars si el perfil está activo |

Regla dura: **nada escucha en `0.0.0.0` por defecto**. La exposición a LAN es
una opción explícita del panel con advertencia.

## 3. Volúmenes y datos

**En Docker (volúmenes nombrados `uxideoar-kit-*`, nunca bind mounts de
datos):** evitan errores de permisos UID/GID en Linux, corrupción de Postgres
sobre NTFS en Windows y lentitud I/O en macOS.

| Volumen | Monte en contenedor | Contenido |
| --- | --- | --- |
| `uxideoar-kit-pgdata` | `/var/lib/postgresql/data` | Base de datos completa |
| `uxideoar-kit-render` | `/data/render` | Videos renderizados |
| `uxideoar-kit-assets` | `/data/assets` | Biblioteca de archivos y fuentes de subtítulos subidas |
| `uxideoar-kit-studio` | `/data/studio` | Proyectos del estudio |
| `uxideoar-kit-avatars` | `/data/avatars` | Fotos y clips de avatares |
| `uxideoar-kit-agents` | `/data/agents` | Agentes de IA por suscripción |
| `uxideoar-kit-voice-models` | `/models` (voice-clone) | Pesos de Chatterbox |
| `uxideoar-kit-matte-models` | `/models` (matte) | Pesos de BiRefNet/rembg |
| `uxideoar-kit-gpu-models` | `/models` (gpu) | Pesos de Wan 2.2 / InfiniteTalk |

**En el host** (`~/.uxideoar-kit/` o `%APPDATA%\UxideoarKit\`): solo
configuración y estado ligero:

- `.env` — secretos y configuración del stack (CSPRNG en el primer arranque,
  modo `0600`; `AI_SECRET_KEY` jamás se regenera).
- `kit.config.json` — preferencias públicas (puerto, perfiles, modo build).
- `compose.kit.yml` — copia del stack que Compose ejecuta.
- `.session-token` — token de la sesión actual del panel (se borra al cerrar).
- `backups/` — respaldos `<YYYYMMDDTHHMMSSZ>/` con `database.dump`,
  `*.tar.gz`, `SHA256SUMS` y `metadata.json`.
- `logs/` y `.operation.lock`.

## 4. Seguridad local

- **`X-Kit-Token` obligatorio:** todas las rutas de la API de control exigen
  la cabecera (comparación `crypto.timingSafeEqual`), salvo `GET /health`.
  El token nace con CSPRNG por sesión; el **BFF** de Next.js
  (`src/app/api/kit/[...path]/route.ts`) lo añade **server-side**, así que el
  navegador nunca lo conoce. Esto neutraliza CSRF y DNS-rebinding desde un
  sitio web externo que intente golpear `127.0.0.1:4080`.
- **CORS** solo para los orígenes `127.0.0.1`/`localhost` del panel.
- **helmet** en ambas apps sin `upgrade-insecure-requests` ni HSTS (todo es
  loopback HTTP; forzar HTTPS rompería Safari/Firefox).
- **Producto en HTTP local:** el stack del producto arranca con
  `LOCAL_HTTP_MODE=true`, `COOKIE_SECURE=false` y
  `NEXT_PUBLIC_LOCAL_HTTP_MODE=true` — banderas añadidas al producto en Fase 0
  que solo alteran el comportamiento cuando se definen; el VPS con HTTPS no
  las usa.
- **Spawn seguro:** la CLI y la API invocan `docker` siempre con
  `spawn(..., { shell: false })` y arreglos de argumentos; los nombres de
  servicio del stream de logs se validan contra una lista cerrada.
- **Cero secretos en Git:** `.env` y `.session-token` viven solo en el host;
  la API jamás los devuelve (solo banderas `initialized`/`hasSecrets`).

## 5. Modo de imágenes

- **Usuarios finales:** imágenes multi-arch publicadas en GHCR
  (`ghcr.io/uxlelmar-eaac/uxideoar-*`), versionadas por `KIT_VERSION`.
- **Desarrollo:** `compose.kit.local.yml` construye contra `../uxideoar-backend`
  y `../uxideoar-frontend` con `--local-build` (build args del Kit:
  `NEXT_PUBLIC_URL_BACK=http://backend:4005`,
  `NEXT_PUBLIC_SITE_URL=http://127.0.0.1:3080`,
  `NEXT_PUBLIC_DISABLE_PWA=true`, `NEXT_PUBLIC_LOCAL_HTTP_MODE=true`, …).
- **Arquitecturas:** `backend`, `frontend`, `manim`, `matte`, `voice-clone`
  y `postgres` en `linux/amd64+arm64`; `motion` y `gpu` solo `linux/amd64`
  (Rhubarb Lip Sync x86_64 y CUDA NVIDIA). El panel y `doctor` lo comunican
  y bloquean `gpu` fuera de Linux+NVIDIA.

## 6. Diferencias frente al despliegue VPS (`rd_proxy`)

| Aspecto | VPS hermano | Uxideoar Kit |
| --- | --- | --- |
| Red | `rd_<slug>` externa + `rd_proxy` (Nginx Proxy Manager) | Red propia `uxideoar-kit-net`, cero dependencias externas |
| TLS | HTTPS público (cookies `Secure`, HSTS, `upgrade-insecure-requests`) | HTTP en loopback (banderas locales en `false`) |
| Datos | Volúmenes del compose del VPS | Volúmenes `uxideoar-kit-*` + respaldos gestionados por el Kit |
| Usuario ROOT | Definido a mano en el `.env` | Generado por CSPRNG y mostrado UNA vez |
| Operación | SSH + `docker compose` a mano | Panel web + CLI con lock de operaciones |
| Puertos | 80/443 públicos | 3080/3081/4080 solo loopback |

## 7. Flujo de arranque (`start`)

1. Lock de operación (evita arranques simultáneos).
2. `EnsureKitEnv`: crea o sincroniza `~/.uxideoar-kit/.env` — en el primer
   arranque genera JWT/`AI_SECRET_KEY`/Postgres/ROOT por CSPRNG y devuelve las
   credenciales para mostrarlas una vez; en los siguientes **nunca** toca
   secretos, solo puertos/URLs y pares `*_URL`/`*_TOKEN` de perfiles.
3. `docker compose -f compose.kit.yml [--profile ...] up -d [--build]`.
4. Espera a que `db`, `backend` y `frontend` estén `healthy` (timeout 180 s).
5. Devuelve `uiUrl` y, si aplicó, `initialRootCredentials`.
