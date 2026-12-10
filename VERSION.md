# Versión del Kit

```yaml
version: 0.3.1
fecha: 2026-12-09
```

Fuente única de la versión del Uxideoar Kit (la lee `scripts/instalar-kit.ts`
y la documenta el CHANGELOG). Las imágenes Docker del producto usan esta
misma versión como etiqueta (`KIT_VERSION`).

## Historial

- `0.3.1` — Vinculación e inicio de sesión directo desde la pantalla inicial
  (resuelve el bloqueo en instalación limpia cuando `kitMode: cloud-agent` aún
  no tiene cuenta vinculada), ejecución en segundo plano sin ventana de
  terminal (`uxideoar-kit open` / `close`), y accesos directos configurables
  para Menú de aplicaciones, Escritorio y Barra/Dock (desde el instalador, CLI
  `uxideoar-kit shortcuts` y la pestaña **Ajustes** en Motor local).

- `0.3.0` — Experiencia unificada en una sola URL (`http://127.0.0.1:3080/app`):
  gateway local en el host con auto-inicio del stack Docker, pantalla mínima de
  arranque/recuperación, eliminación del panel independiente en `:3081` e
  integración de las 7 pestañas de configuración dentro de la propia app en la
  sección **Motor local**.

- `0.2.0` — Copias locales del producto sin login local, volumen único
  `/data/media`, detección de hardware, caché SHA-256, vínculo con la nube
  (sesión viva, verificación Ed25519 de lease, conexión en 1 clic, UI Cloud y
  actualizaciones flexibles) y fix de `.gitignore` para vistas de Logs/Respaldos.

- `0.1.1` — Fix panel: rutas de main.js/standalone, DI Nest (ConfigModule + DockerCliPort), empaquetado frontend sin symlinks absolutos del CI.

- `0.1.0` — Primera versión. Instalador `curl | bash` / `irm | iex`, panel
  local multiplataforma (Windows, Linux, macOS): CLI `uxideoar-kit` + API de
  control (127.0.0.1:4080, `X-Kit-Token`) + panel web (127.0.0.1:3081); stack
  del producto con Compose (volúmenes `uxideoar-kit-*`, solo loopback); doctor;
  backup/restore con SHA-256; reset-data seguro; perfiles opt-in (voz, motion,
  manim, avatares, worker, gpu); empaquetado por SO con Node embebido
  (`linux-amd64`/`darwin-amd64`/…); smoke E2E + smoke del instalador.
