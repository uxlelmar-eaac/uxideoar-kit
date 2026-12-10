# Instalador oficial del Uxideoar Kit para Windows (PowerShell).
#
# Uso:
#   irm https://github.com/uxlelmar-eaac/uxideoar-kit/releases/latest/download/install.ps1 | iex
#   $env:VERSION='0.1.0'; irm …/install.ps1 | iex
#
# Variables:
#   VERSION / UXIDEOAR_KIT_VERSION  — versión sin "v" (default: latest)
#   UXIDEOAR_KIT_HOME               — directorio de datos
#   UXIDEOAR_KIT_REPO               — owner/repo (default: uxlelmar-eaac/uxideoar-kit)
#   UXIDEOAR_KIT_DOWNLOAD_BASE      — base URL alternativa (tests)
#   UXIDEOAR_KIT_SKIP_DOCKER_CHECK  — "1" omite la comprobación de Docker

[CmdletBinding()]
param(
  [string]$Version = "",
  [string]$Shortcuts = "",
  [switch]$NoShortcuts,
  [switch]$Help
)

$ErrorActionPreference = "Stop"

$RepoDefault = "uxlelmar-eaac/uxideoar-kit"
$Repo = if ($env:UXIDEOAR_KIT_REPO) { $env:UXIDEOAR_KIT_REPO } else { $RepoDefault }
$RequestedVersion = if ($Version) {
  $Version
} elseif ($env:VERSION) {
  $env:VERSION
} elseif ($env:UXIDEOAR_KIT_VERSION) {
  $env:UXIDEOAR_KIT_VERSION
} else {
  ""
}
$DownloadBase = if ($env:UXIDEOAR_KIT_DOWNLOAD_BASE) { $env:UXIDEOAR_KIT_DOWNLOAD_BASE.TrimEnd("/") } else { "" }
$SkipDockerCheck = $env:UXIDEOAR_KIT_SKIP_DOCKER_CHECK -eq "1"

function Show-Usage {
  @"
Instala Uxideoar Kit desde el GitHub Release correspondiente.

Uso:
  irm https://github.com/uxlelmar-eaac/uxideoar-kit/releases/latest/download/install.ps1 | iex
  irm …/install.ps1 | iex   # con `$env:VERSION='0.1.0'`

Variables de entorno:
  VERSION / UXIDEOAR_KIT_VERSION   Versión (sin v). Por defecto: latest.
  UXIDEOAR_KIT_HOME                Directorio de datos del Kit.
  UXIDEOAR_KIT_DOWNLOAD_BASE       Base URL de artefactos (tests).
  UXIDEOAR_KIT_SKIP_DOCKER_CHECK=1 Omite la comprobación de Docker.
"@
}

if ($Help) {
  Show-Usage
  return
}

function Get-KitHome {
  if ($env:UXIDEOAR_KIT_HOME -and $env:UXIDEOAR_KIT_HOME.Trim()) {
    return [System.IO.Path]::GetFullPath($env:UXIDEOAR_KIT_HOME)
  }
  $appData = if ($env:APPDATA) { $env:APPDATA } else {
    Join-Path $env:USERPROFILE "AppData\Roaming"
  }
  return Join-Path $appData "UxideoarKit"
}

function Assert-Docker {
  if ($SkipDockerCheck) { return }
  $docker = Get-Command docker -ErrorAction SilentlyContinue
  if (-not $docker) {
    throw "Docker no está en el PATH. Instala Docker Desktop (https://docs.docker.com/desktop/setup/install/windows-install/) y vuelve a ejecutar el instalador."
  }
  try {
    docker info 2>$null | Out-Null
  } catch {
    Write-Warning "docker existe pero el daemon no responde. Abre Docker Desktop antes de usar el Kit."
  }
}

function Resolve-Release {
  param([string]$Requested)

  if ($DownloadBase) {
    if (-not $Requested) {
      throw "Con UXIDEOAR_KIT_DOWNLOAD_BASE debes pasar -Version / VERSION."
    }
    $ver = $Requested.TrimStart("v")
    return @{ Tag = "v$ver"; Version = $ver }
  }

  if (-not $Requested) {
    $apiUrl = "https://api.github.com/repos/$Repo/releases/latest"
  } else {
    $ver = $Requested.TrimStart("v")
    $apiUrl = "https://api.github.com/repos/$Repo/releases/tags/v$ver"
  }

  $release = Invoke-RestMethod -Uri $apiUrl -Headers @{ "User-Agent" = "uxideoar-kit-install" }
  $tag = [string]$release.tag_name
  if (-not $tag) { throw "La respuesta de GitHub no trae tag_name." }
  return @{ Tag = $tag; Version = $tag.TrimStart("v") }
}

function Get-DownloadUrl {
  param([string]$Tag, [string]$File)
  if ($DownloadBase) {
    return "$DownloadBase/$File"
  }
  return "https://github.com/$Repo/releases/download/$Tag/$File"
}

function Test-Sha256 {
  param([string]$ArchivePath, [string]$SumsPath)
  $name = [System.IO.Path]::GetFileName($ArchivePath)
  $line = Get-Content -LiteralPath $SumsPath | Where-Object { $_ -match ("\s" + [regex]::Escape($name) + "$") } | Select-Object -First 1
  if (-not $line) { throw "SHA256SUMS no contiene $name." }
  $expected = ($line -split "\s+")[0].ToLowerInvariant()
  $hash = (Get-FileHash -LiteralPath $ArchivePath -Algorithm SHA256).Hash.ToLowerInvariant()
  if ($hash -ne $expected) {
    throw "Checksum inválido para $name (esperado $expected, obtenido $hash)."
  }
}

Write-Host "== Instalador del Uxideoar Kit =="
Assert-Docker

$platform = "win-x64"
$homeDir = Get-KitHome
New-Item -ItemType Directory -Force -Path $homeDir | Out-Null

$resolved = Resolve-Release -Requested $RequestedVersion
$tag = $resolved.Tag
$version = $resolved.Version
$archive = "uxideoar-kit-$version-win-x64.zip"
$sums = "SHA256SUMS"

Write-Host "Plataforma: $platform"
Write-Host "Versión:    $version ($tag)"
Write-Host "Destino:    $(Join-Path $homeDir 'app')"

$tmp = Join-Path ([System.IO.Path]::GetTempPath()) ("uxideoar-kit-install-" + [guid]::NewGuid().ToString("N"))
New-Item -ItemType Directory -Force -Path $tmp | Out-Null
try {
  $archivePath = Join-Path $tmp $archive
  $sumsPath = Join-Path $tmp $sums

  Write-Host "Descargando $archive ..."
  Invoke-WebRequest -Uri (Get-DownloadUrl -Tag $tag -File $archive) -OutFile $archivePath
  Write-Host "Descargando SHA256SUMS ..."
  Invoke-WebRequest -Uri (Get-DownloadUrl -Tag $tag -File $sums) -OutFile $sumsPath

  Test-Sha256 -ArchivePath $archivePath -SumsPath $sumsPath
  Write-Host "Checksum OK."

  $stage = Join-Path $tmp "stage"
  New-Item -ItemType Directory -Force -Path $stage | Out-Null
  Expand-Archive -LiteralPath $archivePath -DestinationPath $stage -Force

  $extracted = Get-ChildItem -LiteralPath $stage -Directory | Select-Object -First 1
  if (-not $extracted) { throw "El archivo descargado no contiene un directorio de paquete." }

  $existingCmd = Join-Path $homeDir "uxideoar-kit.cmd"
  if ((Test-Path -LiteralPath $existingCmd) -and (-not $DownloadBase)) {
    try { & $existingCmd close 2>$null | Out-Null } catch {}
  }

  $appNext = Join-Path $homeDir "app.next"
  $appDir = Join-Path $homeDir "app"
  if (Test-Path -LiteralPath $appNext) { Remove-Item -LiteralPath $appNext -Recurse -Force }
  Move-Item -LiteralPath $extracted.FullName -Destination $appNext
  if (Test-Path -LiteralPath $appDir) { Remove-Item -LiteralPath $appDir -Recurse -Force }
  Move-Item -LiteralPath $appNext -Destination $appDir

  $composeSrc = Join-Path $appDir "compose.kit.yml"
  if (Test-Path -LiteralPath $composeSrc) {
    Copy-Item -LiteralPath $composeSrc -Destination (Join-Path $homeDir "compose.kit.yml") -Force
  }
  $envExample = Join-Path $appDir ".env.kit.example"
  if (Test-Path -LiteralPath $envExample) {
    Copy-Item -LiteralPath $envExample -Destination (Join-Path $homeDir ".env.kit.example") -Force
  }

  $launcher = Join-Path $appDir "uxideoar-kit.cmd"
  if (-not (Test-Path -LiteralPath $launcher)) {
    throw "Falta el launcher en el paquete: $launcher"
  }

  # Comando en el home del Kit (sin tocar el registro).
  $cmdPath = Join-Path $homeDir "uxideoar-kit.cmd"
  @"
@echo off
REM Wrapper instalado por install.ps1 del Uxideoar Kit.
"$launcher" %*
"@ | Set-Content -LiteralPath $cmdPath -Encoding ASCII

  foreach ($iconName in @("icon.png", "icon.ico")) {
    $iconSrc = Join-Path $appDir $iconName
    if (Test-Path -LiteralPath $iconSrc) {
      Copy-Item -LiteralPath $iconSrc -Destination (Join-Path $homeDir $iconName) -Force
    }
  }

  $shortcutsSpec = if ($Shortcuts) { $Shortcuts } elseif ($env:UXIDEOAR_KIT_SHORTCUTS) { $env:UXIDEOAR_KIT_SHORTCUTS } else { "" }
  if (-not $NoShortcuts -and (-not $DownloadBase -or $shortcutsSpec)) {
    if (-not $shortcutsSpec) {
      if (-not $env:CI -and [Environment]::UserInteractive) {
        Write-Host ""
        Write-Host "¿Dónde quieres crear accesos directos de Uxideoar (para abrir sin terminal)?"
        Write-Host "  1) Menú Inicio [predeterminado]"
        Write-Host "  2) Menú Inicio + Escritorio"
        Write-Host "  3) Ninguno (solo desde terminal)"
        $choice = Read-Host "Elige una opción [1-3] (Enter = 1)"
        switch ($choice) {
          "2" { $shortcutsSpec = "menu,desktop" }
          "3" { $shortcutsSpec = "none" }
          default { $shortcutsSpec = "menu" }
        }
      } elseif (-not $env:CI) {
        $shortcutsSpec = "menu"
      }
    }
    if ($shortcutsSpec -and $shortcutsSpec -ne "none" -and $shortcutsSpec -ne "ninguno") {
      try {
        & $cmdPath shortcuts --set $shortcutsSpec
      } catch {
        Write-Warning "No se pudieron configurar los accesos directos automáticamente: $_"
      }
    }
  }

  Write-Host ""
  Write-Host "Instalación completada."
  Write-Host "Comando instalado en: $cmdPath"
  Write-Host "Añade esa carpeta al PATH del usuario para usar 'uxideoar-kit' desde cualquier terminal."
  Write-Host ""
  Write-Host "Siguiente paso:"
  Write-Host "  Abre Uxideoar desde el acceso directo o ejecuta: & `"$cmdPath`" open"
  Write-Host "  # se inicia en segundo plano (sin terminal) en http://127.0.0.1:3080/app"
  Write-Host "  # puedes cambiar tus accesos directos luego con: & `"$cmdPath`" shortcuts --set menu,desktop"
}
finally {
  if (Test-Path -LiteralPath $tmp) {
    Remove-Item -LiteralPath $tmp -Recurse -Force -ErrorAction SilentlyContinue
  }
}
