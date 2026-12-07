# Instalar Uxideoar Kit paso a paso

Guía por sistema operativo. El único prerequisito es **Docker**; el paquete
del Kit trae todo lo demás (incluido el runtime de Node, si usaste el
instalador con runtime embebido).

---

## Windows 10/11 (x64)

1. **Instala Docker Desktop con WSL2**
   1. Descarga [Docker Desktop for Windows](https://www.docker.com/products/docker-desktop/).
   2. Ejecuta el instalador y deja marcada «Use WSL 2 instead of Hyper-V».
   3. Si Windows pide activar WSL2, abre PowerShell como administrador y
      ejecuta `wsl --install`, luego reinicia.
   4. Abre Docker Desktop y espera a que el icono de la ballena esté en verde.
2. **Descarga el paquete** `uxideoar-kit-<versión>-win-x64.zip` y descomprímelo
   en una carpeta sin acentos ni espacios idealmente (p. ej. `C:\UxideoarKit`).
3. **Arranca el panel**: doble clic en `uxideoar-kit.cmd` o desde PowerShell:
   ```powershell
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
2. **Descarga el paquete** correspondiente:
   - `uxideoar-kit-<versión>-darwin-arm64.tar.gz` (M1/M2/M3/M4)
   - `uxideoar-kit-<versión>-darwin-amd64.tar.gz` (Intel)
3. **Arranca el panel**:
   ```bash
   tar -xzf uxideoar-kit-*.tar.gz
   cd uxideoar-kit-*/
   ./uxideoar-kit panel
   ```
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
4. **Descarga el paquete** `uxideoar-kit-<versión>-linux-<amd64|arm64>.tar.gz`:
   ```bash
   tar -xzf uxideoar-kit-*.tar.gz
   cd uxideoar-kit-*/
   ./uxideoar-kit panel
   ```
   Si tu navegador no se abre solo, entra a `http://127.0.0.1:3081`.

> **Servidores sin escritorio:** usa solo la CLI
> (`./uxideoar-kit start --no-open`) y accede a `http://127.0.0.1:3080`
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
