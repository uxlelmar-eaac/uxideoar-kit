# Instalar Uxideoar Kit paso a paso

Guía por sistema operativo. El único prerequisito es **Docker**; el paquete
del Kit trae todo lo demás (incluido el runtime de Node, si usaste el
instalador con runtime embebido). Los Releases del repositorio deben ser
**públicos** para que el instalador de una línea funcione sin token.

## Instalación rápida (recomendada)

Con Docker ya instalado y en marcha:

```bash
# Linux / macOS (y Git Bash en Windows)
curl -fsSL https://github.com/uxlelmar-eaac/uxideoar-kit/releases/latest/download/install.sh | bash
uxideoar-kit panel
```

```powershell
# Windows (PowerShell)
irm https://github.com/uxlelmar-eaac/uxideoar-kit/releases/latest/download/install.ps1 | iex
& "$env:APPDATA\UxideoarKit\uxideoar-kit.cmd" panel
```

Versión concreta: `VERSION=0.1.0 bash …` o `$env:VERSION='0.1.0'; irm … | iex`.

El instalador verifica `SHA256SUMS`, deja el paquete en `~/.uxideoar-kit/app`
(o `%APPDATA%\UxideoarKit\app`) y registra el comando `uxideoar-kit`.

---

## Windows 10/11 (x64)

1. **Instala Docker Desktop con WSL2**
   1. Descarga [Docker Desktop for Windows](https://www.docker.com/products/docker-desktop/).
   2. Ejecuta el instalador y deja marcada «Use WSL 2 instead of Hyper-V».
   3. Si Windows pide activar WSL2, abre PowerShell como administrador y
      ejecuta `wsl --install`, luego reinicia.
   4. Abre Docker Desktop y espera a que el icono de la ballena esté en verde.
2. **Instala el Kit** con PowerShell (recomendado) o descarga manual:
   ```powershell
   irm https://github.com/uxlelmar-eaac/uxideoar-kit/releases/latest/download/install.ps1 | iex
   ```
   Manual: descarga `uxideoar-kit-<versión>-win-x64.zip` y descomprímelo
   en una carpeta sin acentos ni espacios (p. ej. `C:\UxideoarKit`).
3. **Arranca el panel**:
   ```powershell
   & "$env:APPDATA\UxideoarKit\uxideoar-kit.cmd" panel
   # o, instalación manual:
   cd C:\UxideoarKit
   .\uxideoar-kit.cmd panel
   ```
4. Sigue el asistente del panel (Diagnóstico → Iniciar Uxideoar).

> **Nota:** el primer arranque descarga varias imágenes Docker (~2-4 GB).
> Las siguientes veces arranca en segundos.

---

## macOS (Intel y Apple Silicon)

1. **Instala Docker Desktop**
   1. Descarga [Docker Desktop for Mac](https://www.docker.com/products/docker-desktop/)
      — elige el instalador según tu chip (Intel o Apple Silicon).
   2. Arrastra la app a *Aplicaciones*, ábrela y concede los permisos que
      pida (privileged helper).
2. **Instala el Kit** (recomendado):
   ```bash
   curl -fsSL https://github.com/uxlelmar-eaac/uxideoar-kit/releases/latest/download/install.sh | bash
   uxideoar-kit panel
   ```
   Manual: descarga el paquete correspondiente
   (`…-darwin-arm64.tar.gz` o `…-darwin-amd64.tar.gz`), descomprímelo y
   ejecuta `./uxideoar-kit panel`.
   Si macOS bloquea el binario por *Gatekeeper*: clic derecho → **Abrir** la
   primera vez, o `xattr -d com.apple.quarantine uxideoar-kit`.

> **Nota Apple Silicon:** el núcleo (UI, API, base de datos, voz, Manim,
> avatares) corre nativo en ARM64. El perfil `motion` corre emulado
> (linux/amd64) y es más lento; el perfil `gpu` no está disponible en macOS.
> La firma/notarización Apple del instalador está prevista para v1.1.

---

## Linux (amd64 y arm64)

1. **Instala Docker Engine** (no docker.io de la distro si puedes evitarlo):
   ```bash
   curl -fsSL https://get.docker.com | sh
   ```
   O sigue la guía oficial de tu distribución:
   <https://docs.docker.com/engine/install/>.
2. **Usa docker sin `sudo`** (cierra sesión y vuelve a entrar después):
   ```bash
   sudo usermod -aG docker "$USER"
   ```
3. **Verifica Compose v2**:
   ```bash
   docker compose version    # >= 2.20
   ```
4. **Instala el Kit** (recomendado):
   ```bash
   curl -fsSL https://github.com/uxlelmar-eaac/uxideoar-kit/releases/latest/download/install.sh | bash
   uxideoar-kit panel
   ```
   Manual: descarga `uxideoar-kit-<versión>-linux-<amd64|arm64>.tar.gz`,
   descomprímelo y ejecuta `./uxideoar-kit panel`.
   Si tu navegador no se abre solo, entra a `http://127.0.0.1:3081`.

> **Servidores sin escritorio:** usa solo la CLI
> (`uxideoar-kit start --no-open`) y accede a `http://127.0.0.1:3080`
> mediante un túnel SSH: `ssh -L 3080:127.0.0.1:3080 tu-servidor`.

---

## Después de instalar (todos los sistemas)

1. En el panel, revisa **Diagnóstico**: todo lo «requerido» debe estar en OK.
2. Pulsa **Iniciar Uxideoar**. La primera vez se generan los secretos y se
   te muestra el usuario y contraseña del administrador (guarda esa ventana).
3. **Activa motores opcionales** en *Perfiles*: voz local, motion, Manim,
   avatares, worker de render o GPU. El Kit conecta cada uno solo.
4. **Haz tu primer respaldo** en la pestaña *Respaldos* cuando tengas datos
   que te importen.

## Desinstalar

- Panel → *Configuración* → **Zona peligrosa** → *Desinstalar Kit*.
- O por CLI: `./uxideoar-kit uninstall --yes`
  (añade `--purge-data` para borrar también datos/respaldos y
  `--purge-images` para liberar las imágenes Docker).
