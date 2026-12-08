# Versión del Kit

```yaml
version: 0.1.0
fecha: 2026-12-08
```

Fuente única de la versión del Uxideoar Kit (la lee `scripts/instalar-kit.ts`
y la documenta el CHANGELOG). Las imágenes Docker del producto usan esta
misma versión como etiqueta (`KIT_VERSION`).

## Historial

- `0.1.0` — Primera versión. Instalador `curl | bash` / `irm | iex`, panel
  local multiplataforma (Windows, Linux, macOS): CLI `uxideoar-kit` + API de
  control (127.0.0.1:4080, `X-Kit-Token`) + panel web (127.0.0.1:3081); stack
  del producto con Compose (volúmenes `uxideoar-kit-*`, solo loopback); doctor;
  backup/restore con SHA-256; reset-data seguro; perfiles opt-in (voz, motion,
  manim, avatares, worker, gpu); empaquetado por SO con Node embebido
  (`linux-amd64`/`darwin-amd64`/…); smoke E2E + smoke del instalador.
