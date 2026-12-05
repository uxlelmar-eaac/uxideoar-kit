# Plan — Uxideoar Kit (instalable en Windows, Linux y macOS)

Documento de planificación para empaquetar **Uxideoar** como producto local multiplataforma: **`uxideoar-kit`**.

Estado: borrador de plan (sin implementación).  
Alcance: frontend (`uxideoar-frontend`), backend (`uxideoar-backend`), Postgres, herramientas de render y sidecars opcionales.

---

## 1. Objetivo

Que un usuario final pueda **instalar y abrir Uxideoar en su máquina** en Windows, Linux o macOS, sin clonar repos ni conocer Nest/Next/Prisma, y en pocos minutos esté en la UI listo para probar.

**Resultado esperado del Kit v1**

1. Instalador o paquete por SO (o un único flujo basado en Docker).
2. Un comando / acceso directo: **Abrir Uxideoar**.
3. Stack local levantado: UI + API + DB + ffmpeg/TTS mínimos.
4. Datos persistentes en disco del usuario (assets, renders, studio, avatares).
5. Desinstalación limpia o al menos documentada.

**Fuera de v1 (explícito)**

- Sustituir el despliegue VPS/producción actual.
- Empaquetar GPU NVIDIA / Manim / Motion como “siempre incluidos”.
- Tiendas (Microsoft Store, Mac App Store) — fase posterior.

---

## 2. Qué es hoy la app (restricciones reales)

Uxideoar **no es una SPA estática**: es un sistema local/servidor.

| Pieza | Rol | Implicación para el kit |
| --- | --- | --- |
| Next.js frontend | UI en `:3005` (dev) / standalone | Hay que servirla; reescribe `/backend` y `/auth` al API |
| NestJS backend | API, auth, assets, render | Necesita Node 20+, env, volúmenes |
| PostgreSQL | Metadatos de todo el producto | Obligatorio en el kit |
| `var/assets`, `var/render` | Biblioteca y videos | Persistencia en host |
| `storage/avatars`, `storage/studio`, `storage/subtitle-fonts` | Avatares, workspace studio, fuentes usuario | Persistencia en host |
| ffmpeg / ffprobe / edge-tts | Render y narración | Deben ir en la imagen o en el runtime del kit |
| Sidecars (motion, manim, gpu, voice-clone, matte) | Opcionales por perfiles Compose | Kit “core” sin ellos; “plus” con perfiles |

Ya existe experiencia de despliegue con Docker (`docker-compose.yml` del backend, `docker-compose.prod.yml` del frontend) y un panel ROOT de **preparación** del entorno. El kit debe **aprovechar eso**, no reinventarlo.

---

## 3. Decisión de arquitectura recomendada

### Opción elegida para Kit v1: **Docker Kit + launcher**

**Por qué**

- Un solo artefacto lógico funciona en **Windows / Linux / macOS** (con Docker Desktop o Engine).
- Ya empaquetamos dependencias nativas pesadas (ffmpeg, TTS, sidecars) en imágenes.
- Evita tres pipelines nativos distintos (WiX / pkg / AppImage) en la primera versión.
- Alinea con el compose y la documentación de despliegue actuales.

**Forma del producto**

```
uxideoar-kit/
  compose.kit.yml          # stack local autocontenido (db + backend + frontend [+ perfiles])
  .env.kit.example         # plantilla sin secretos
  launcher/                # CLI o app mínima “Abrir / Parar / Logs / Reset”
  docs/INSTALAR.md
  scripts/                 # doctor, backup, wipe-data
```

**Experiencia de usuario**

1. Instala Docker Desktop (Win/Mac) o Docker Engine (Linux) — único prerequisito.
2. Descarga / instala **Uxideoar Kit**.
3. Ejecuta `uxideoar-kit start` (o el acceso directo).
4. El launcher:
   - comprueba Docker;
   - genera `.env` y secretos si faltan;
   - `docker compose -f compose.kit.yml up -d`;
   - espera healthchecks;
   - abre el navegador en `http://127.0.0.1:<PUERTO_UI>`.
5. `uxideoar-kit stop` / `status` / `logs` / `reset-data`.

### Opción diferida (Kit v2): **cáscara de escritorio**

Envólver el launcher en **Tauri** o **Electron** solo como UI nativa (bandeja, “Abrir”, “Parar”), sin reimplementar el backend dentro del binario. El motor sigue siendo Compose.

### Opción descartada para v1: instaladores 100 % nativos sin Docker

Demasiado costoso (Node + Postgres + ffmpeg + Python TTS + sidecars × 3 SO × arch). Solo tiene sentido si el requisito de negocio prohíbe Docker.

---

## 4. Stack del Kit (compose.kit.yml)

### Perfil `core` (mínimo instalable)

Servicios:

1. **`db`** — Postgres (volumen `kit-pgdata`).
2. **`backend`** — imagen del API con:
   - `ASSETS_DIR`, `RENDER_WORKSPACE_DIR`, `STUDIO_STORAGE_DIR`, `AVATARS_STORAGE_DIR` apuntando a volúmenes/bind mounts bajo el directorio de datos del usuario.
   - migraciones al arrancar (`RUN_MIGRATIONS=true` en una sola instancia).
   - seed ROOT (o usuario kit de demo) controlado por env.
3. **`frontend`** — imagen Next standalone, proxy interno al backend, `NEXT_PUBLIC_*` fijados al build del kit (`http://127.0.0.1:...`).

Puertos publicados solo en loopback:

- UI: `127.0.0.1:3080` (o configurable).
- API: no publicar al host si el frontend ya hace de puerta; opcional `127.0.0.1:4005` para depuración.

### Perfiles opcionales (mismo kit, opt-in)

| Perfil | Servicio | Nota |
| --- | --- | --- |
| `motion` | sidecar motion | CPU |
| `manim` | sidecar manim | CPU, más pesado |
| `voz` | voice-clone | CPU, modelos grandes |
| `gpu` | worker GPU | Solo Linux + NVIDIA + toolkit |
| `worker` | worker de render separado | Máquinas con poca RAM en la API |

El launcher puede ofrecer: **Core** | **Core + voz** | **Completo CPU** | **GPU (avanzado)**.

---

## 5. Datos y rutas en la máquina del usuario

Unificar persistencia fuera de contenedores efímeros:

```
~/.uxideoar-kit/                 # o %APPDATA%\UxideoarKit en Windows
  .env
  data/
    pg/                          # volumen Postgres (o bind)
    assets/                      # ≡ var/assets
    render/                      # ≡ var/render
    studio/                      # ≡ storage/studio
    avatars/                     # ≡ storage/avatars
    subtitle-fonts/              # ≡ storage/subtitle-fonts
  logs/
  backups/
```

El launcher debe documentar y ofrecer:

- `uxideoar-kit backup` — DB + carpetas de media (reutilizar ideas de `ops/backup.sh`).
- `uxideoar-kit reset-data` — borra media + trunca contenido (como la limpieza hecha en desarrollo), **sin** borrar la instalación.

---

## 6. Empaque por sistema operativo

### v1 — distribución práctica

| SO | Entrega | Notas |
| --- | --- | --- |
| **Windows** | ZIP + `UxideoarKit.exe` (launcher) o instalador NSIS/Inno que copia el kit y crea acceso directo | Requiere Docker Desktop |
| **macOS** | `.dmg` o `.pkg` con launcher + compose; notarización Apple en v1.1 | Docker Desktop |
| **Linux** | `.tar.gz` + binario launcher; opcional `.deb` / AppImage del launcher | Docker Engine + Compose v2 |

Las **imágenes Docker** se publican en un registry (GHCR u otro) etiquetadas `uxideoar-kit/frontend:x.y.z`, `uxideoar-kit/backend:x.y.z`, para que el primer `start` haga pull y no compile en la máquina del usuario.

### Build CI del kit

Pipeline (GitHub Actions / similar) en matriz:

1. Build + push imágenes `linux/amd64` (y `arm64` si se soporta Mac Apple Silicon).
2. Empaquetar `uxideoar-kit` (compose + launcher + docs) por SO.
3. Smoke test: `compose.kit.yml up` → health → login seed → subir un asset de prueba.

---

## 7. Launcher (responsabilidades mínimas)

Binario o script estable (`uxideoar-kit`):

| Comando | Acción |
| --- | --- |
| `doctor` | Docker, Compose, puertos libres, disco, GPU opcional |
| `start` | up -d, wait healthy, abrir navegador |
| `stop` | compose stop |
| `restart` | stop + start |
| `status` | ps + health JSON |
| `logs` | compose logs -f |
| `update` | pull imágenes + migrate + recreate |
| `backup` / `restore` | datos de usuario |
| `reset-data` | limpia producto (no la app) |
| `uninstall` | stop + opción de borrar `~/.uxideoar-kit` |

Implementación sugerida: Go o Node empaquetado (una sola binario multi-OS), sin depender de `pnpm` en el cliente.

---

## 8. Seguridad y configuración del Kit

- Generar en el primer arranque: `JWT_SECRET`, `JWT_REFRESH_SECRET`, `AI_SECRET_KEY`, passwords de Postgres.
- `AUTH_REGISTRATION_ENABLED` configurable; por defecto kit puede crear un **usuario local demo** documentado o forzar seed ROOT y cambio de contraseña al primer login.
- Escuchar solo en `127.0.0.1` por defecto (no exponer la LAN hasta que el usuario lo active).
- No incluir claves de proveedores de IA en el paquete; el usuario las configura en la UI (conexiones AI), igual que hoy.
- Tokens de sidecars generados por el launcher si se activan perfiles.

---

## 9. Relación con el monorepo actual

Propuesta de carpeta nueva en la raíz del workspace:

```
uxideoar/
  PLAN-uxideoar-kit.md          # este documento
  uxideoar-kit/                 # (nuevo) producto instalable
    compose.kit.yml
    launcher/
    scripts/
    docs/
  uxideoar-frontend/            # sin cambios de producto; solo ajustes de build kit
  uxideoar-backend/             # sin cambios de producto; env/paths ya soportan volúmenes
```

Cambios mínimos esperados en los repos existentes:

1. **Frontend:** target de build “kit” con `NEXT_PUBLIC_URL_BACK` apuntando al hostname interno Compose; modo standalone ya existe (`pnpm start` → `.next/standalone`).
2. **Backend:** imagen ya lista; asegurar defaults de paths vía env (ya hay `ASSETS_DIR`, `RENDER_WORKSPACE_DIR`, `STUDIO_STORAGE_DIR`, …).
3. **Compose kit:** redes internas propias (no depender de `rd_proxy` del VPS).
4. **Docs:** separar “Despliegue servidor” vs “Kit local”.

---

## 10. Fases de entrega

### Fase 0 — Alineación (1–2 días)

- Congelar requisitos: ¿Docker obligatorio? ¿usuario demo? ¿puerto fijo?
- Inventariar env mínimo del kit a partir de `.env.example`.
- Decidir registry y esquema de versiones (`0.1.0-kit`).

### Fase 1 — Compose Kit core (3–5 días)

- Escribir `compose.kit.yml` (db + backend + frontend).
- Bind mounts / volúmenes de datos bajo `~/.uxideoar-kit/data`.
- Healthchecks + script de espera.
- Probar en Linux host; documentar Windows/Mac con Docker Desktop.

### Fase 2 — Launcher CLI (3–5 días)

- `doctor`, `start`, `stop`, `status`, `logs`, `reset-data`.
- Generación de `.env` y secretos.
- Apertura del navegador al quedar healthy.

### Fase 3 — Empaque multi-OS (3–5 días)

- CI: build/push imágenes + artefactos ZIP/tar/dmg-lite.
- README de instalación de una página.
- Smoke test automatizado del core.

### Fase 4 — Perfiles opcionales (iterativo)

- `voz`, `motion`, `manim`; GPU solo documentado en Linux.
- UI del launcher o flags: `uxideoar-kit start --profile voz`.

### Fase 5 — Cáscara de escritorio (opcional)

- Tauri/Electron que llama al mismo CLI.
- Icono bandeja: Abrir, Parar, Actualizar.

---

## 11. Criterios de aceptación (Kit v1)

1. En una máquina limpia **con Docker**, sin Node/pnpm instalados, el usuario termina en la UI autenticable.
2. Tras reiniciar el PC y `uxideoar-kit start`, **persisten** proyectos, assets y renders.
3. `reset-data` deja la app usable “como recién instalada” (DB de contenido vacía + carpetas media vacías; estilos de sistema reseedeados).
4. Funciona el camino feliz mínimo: login → generar/subir una imagen → verla en Escenas/Biblioteca (sin sidecars GPU).
5. Misma versión de imágenes etiquetada en Win / Linux / Mac (amd64; arm64 si se declara soporte).
6. No se publican secretos en el repo ni en el instalador.

---

## 12. Riesgos y mitigaciones

| Riesgo | Mitigación |
| --- | --- |
| Docker Desktop no instalado / permisos | `doctor` con mensajes claros + enlace de descarga |
| Apple Silicon vs amd64 | Publicar multi-arch; probar M-series pronto |
| Imágenes muy pesadas (sidecars/modelos) | Core liviano; perfiles opt-in; pull bajo demanda |
| Puertos ocupados | `doctor` + `KIT_UI_PORT` configurable |
| Confundir Kit con prod VPS | Compose y docs separados; sin redes `rd_proxy` |
| Datos huérfanos tras borrar archivos a mano | `reset-data` y backup documentados; no borrar DB sin el comando |

---

## 13. Decisiones abiertas (resolver antes de implementar)

1. ¿Docker es requisito aceptable para el cliente final del Kit?
2. ¿Usuario inicial: solo ROOT seed, o cuenta demo `hola@…` embebida?
3. ¿Nombre comercial del ejecutable / icono / publisher?
4. ¿Soporte oficial a `linux/arm64` y Apple Silicon en v1?
5. ¿Los sidecars entran en el mismo instalador o en “addons” descargables?
6. ¿Actualizaciones automáticas del launcher o solo `uxideoar-kit update` manual?

---

## 14. Próximo paso concreto

Cuando se apruebe este plan:

1. Crear carpeta `uxideoar-kit/` en la raíz.
2. Implementar **Fase 1** (`compose.kit.yml` core + datos bajo `~/.uxideoar-kit`).
3. Validar en esta máquina Linux; luego repetir checklist en Windows y macOS con Docker Desktop.

---

*Última actualización: 2026-03-05 — plan inicial para uxideoar-kit.*
