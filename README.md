# Uxideoar Kit

**Uxideoar Kit** instala y controla Uxideoar en tu propio equipo con Docker:
un comando, un panel web local y todo el tráfico confinado a tu máquina
(`127.0.0.1`).

- **Prerequisito único:** Docker Desktop (Windows/macOS) o Docker Engine
  (Linux). Sin Node, sin pnpm, sin bases de datos que instalar.
- **Qué instala:** la app completa de Uxideoar (UI + API + PostgreSQL) y, si
  quieres, motores opcionales: clonado de voz, motion graphics, Manim,
  recorte de avatares, worker de render dedicado y worker GPU.
- **Privacidad:** nada sale de tu equipo. El panel y el producto solo
  escuchan en `127.0.0.1` y la API de control exige un token de sesión que el
  navegador jamás ve.

## Instalación

### Opción A — Un comando (recomendada; sin Node en el equipo)

1. Instala [Docker Desktop](https://www.docker.com/products/docker-desktop/)
   (Windows/macOS) o Docker Engine (ver [docs/INSTALAR.md](docs/INSTALAR.md)).
2. Instala el Kit desde el último Release público:

   ```bash
   # Linux / macOS (y Git Bash)
   curl -fsSL https://github.com/uxlelmar-eaac/uxideoar-kit/releases/latest/download/install.sh | bash
   ```

   ```powershell
   # Windows (PowerShell)
   irm https://github.com/uxlelmar-eaac/uxideoar-kit/releases/latest/download/install.ps1 | iex
   ```

   El script descarga el paquete de tu plataforma, verifica `SHA256SUMS`, lo
   deja en `~/.uxideoar-kit/app` (o `%APPDATA%\UxideoarKit\app`) y registra el
   comando `uxideoar-kit`. Versión concreta: `VERSION=0.1.0` (o `-Version 0.1.0`).
3. Abre Uxideoar (auto-inicia Docker y entra directo a la app):

   ```bash
   uxideoar-kit open
   ```
   *(También funciona `uxideoar-kit panel` como alias).*

### Opción B — Descarga manual del paquete

1. Con Docker ya instalado, descarga de *Releases* el archivo de tu sistema
   (`uxideoar-kit-<versión>-linux-amd64.tar.gz`, `…-darwin-arm64.tar.gz`,
   `…-win-x64.zip`, …) y descomprímelo.
2. Arranca desde la carpeta descomprimida:

   ```bash
   ./uxideoar-kit panel        # Linux / macOS
   uxideoar-kit.cmd panel      # Windows
   ```

   Verifica los hashes con `SHA256SUMS` (`sha256sum -c SHA256SUMS`).

### Opción C — Desde el código fuente (con Node >= 24 y pnpm)

```bash
git clone https://github.com/uxlelmar-eaac/uxideoar-kit.git
cd uxideoar-kit
pnpm install
pnpm build
pnpm install:kit      # asistente: doctor + copia compose + comando en el PATH
```

El asistente muestra el plan antes de escribir (mismo estilo que el pack
uxyngraphar) y es idempotente: se puede volver a ejecutar sin sorpresas.

### Primer arranque (todas las opciones)

1. El navegador se abre directamente en `http://127.0.0.1:3080/app`. Si el stack
   de Docker estaba detenido, se inicia automáticamente mientras ves una breve
   pantalla de carga y entra directo a tu espacio de trabajo.
2. Toda la administración local (Stack, Nube, Diagnóstico, Perfiles, Registros,
   Respaldos y Ajustes) vive dentro de la propia app, en la sección **Motor
   local** del menú lateral.

## Comandos

| Comando | Qué hace |
| --- | --- |
| `uxideoar-kit open` (o `panel`) | Levanta el servicio local, auto-inicia Docker si está detenido y abre Uxideoar en `http://127.0.0.1:3080/app` |
| `uxideoar-kit doctor` | Comprueba prerequisitos (Docker, puertos, disco) |
| `uxideoar-kit start` | Inicia el stack de Uxideoar |
| `uxideoar-kit stop` | Detiene el stack (los datos se conservan) |
| `uxideoar-kit restart` | Reinicia el stack |
| `uxideoar-kit status` | Muestra contenedores y salud |
| `uxideoar-kit logs [servicio]` | Registros en vivo (`--no-follow` para salir) |
| `uxideoar-kit update` | Descarga imágenes nuevas y actualiza |
| `uxideoar-kit backup` | Respaldo completo con verificación SHA-256 |
| `uxideoar-kit restore <id> --yes` | Restaura un respaldo |
| `uxideoar-kit reset-data --yes` | Borra datos de usuario (migraciones intactas) |
| `uxideoar-kit uninstall --yes` | Elimina contenedores (`--purge-data`, `--purge-images`) |

Todos los comandos existen también como botones del panel web.

## Datos y respaldos

Todo lo que persiste vive en volúmenes de Docker (`uxideoar-kit-*`); en tu
carpeta de usuario quedan solo la configuración, los secretos (`0600`) y los
respaldos:

- Linux/macOS: `~/.uxideoar-kit/`
- Windows: `%APPDATA%\UxideoarKit\`

El respaldo **no** incluye el archivo `.env` (guarda tus llaves de IA): si
usas conexiones de IA, respalda ese archivo aparte.

## Solución de problemas

- **«El comando docker no responde»**: abre Docker Desktop y espera a que
  esté en verde; luego `uxideoar-kit doctor`.
- **Puerto 3080/3081/4080 ocupado**: cambia el puerto en *Configuración* del
  panel (o con `KIT_UI_PORT` en el `.env` del Kit).
- **Perfiles motion/gpu en Mac o Windows**: `motion` corre emulado en ARM
  (más lento) y `gpu` requiere Linux con NVIDIA; el panel lo indica.
- **Se me olvidó la contraseña del ROOT**: está en el `.env` de tu carpeta de
  datos (`~/.uxideoar-kit/.env`), o usa *Limpiar datos* con «conservar ROOT»
  desactivado para recrearla.
- Más detalle: [docs/INSTALAR.md](docs/INSTALAR.md) y
  [docs/ARQUITECTURA.md](docs/ARQUITECTURA.md).

## Desarrollo (contribuidores)

```bash
pnpm install
pnpm build       # compila backend y frontend del Kit
pnpm test        # tests de ambos paquetes
pnpm kit:cli doctor
```

Para probar el stack construyendo las imágenes del producto contra los repos
hermanos (`uxideoar-backend`, `uxideoar-frontend` en el mismo directorio
padre), activa el modo local en *Configuración* o usa:

```bash
pnpm kit:cli start --local-build --no-open
```

Empaquetado: `pnpm package:release -- --target current` (o `--all`).

---

*Última actualización: 2026-12-07.*
