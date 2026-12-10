import { Injectable } from '@nestjs/common';
import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import {
  chmod,
  copyFile,
  lstat,
  mkdir,
  readFile,
  rm,
  symlink,
  unlink,
  writeFile,
} from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { kitHome } from '../../../common/config/kit-paths';

export type ShortcutType = 'menu' | 'desktop' | 'taskbar';
export type ShortcutPlatform = 'linux' | 'darwin' | 'win32';

export interface ShortcutOptionDto {
  readonly type: ShortcutType;
  readonly label: string;
  readonly supported: boolean;
  readonly installed: boolean;
  readonly path?: string;
  readonly note?: string;
}

export interface ShortcutsStatusDto {
  readonly platform: ShortcutPlatform;
  readonly launcherPath: string | null;
  readonly iconPath: string | null;
  readonly options: ShortcutOptionDto[];
}

export interface ApplyShortcutsResultDto {
  readonly status: ShortcutsStatusDto;
  readonly warnings: string[];
}

const DESKTOP_MARKER = 'uxideoar-kit-shortcut';
const DESKTOP_FILENAME = 'uxideoar-kit.desktop';
const VALID_TYPES: readonly ShortcutType[] = ['menu', 'desktop', 'taskbar'];

@Injectable()
export class ShortcutsService {
  async getStatus(): Promise<ShortcutsStatusDto> {
    const platform = currentPlatform();
    const launcherPath = resolveLauncherPath(platform);
    const iconPath = resolveExistingIconPath(platform);

    if (platform === 'win32') {
      const menuPath = windowsShortcutPath('menu');
      const desktopPath = windowsShortcutPath('desktop');
      return {
        platform,
        launcherPath,
        iconPath,
        options: [
          {
            type: 'menu',
            label: 'Menú Inicio',
            supported: true,
            installed: Boolean(menuPath && existsSync(menuPath)),
            ...(menuPath ? { path: menuPath } : {}),
          },
          {
            type: 'desktop',
            label: 'Escritorio',
            supported: true,
            installed: Boolean(desktopPath && existsSync(desktopPath)),
            ...(desktopPath ? { path: desktopPath } : {}),
          },
          {
            type: 'taskbar',
            label: 'Barra de tareas',
            supported: false,
            installed: false,
            note: 'Windows no permite anclar automáticamente: abre el Menú Inicio, haz clic derecho en Uxideoar y elige «Anclar a la barra de tareas».',
          },
        ],
      };
    }

    if (platform === 'darwin') {
      const appPath = macAppPath();
      const desktopLink = path.join(
        resolveDesktopDir('darwin'),
        'Uxideoar.app',
      );
      return {
        platform,
        launcherPath,
        iconPath,
        options: [
          {
            type: 'menu',
            label: 'Aplicaciones (Launchpad)',
            supported: true,
            installed: existsSync(appPath),
            path: appPath,
          },
          {
            type: 'desktop',
            label: 'Escritorio',
            supported: true,
            installed: await pathExistsOrSymlink(desktopLink),
            path: desktopLink,
          },
          {
            type: 'taskbar',
            label: 'Dock',
            supported: true,
            installed: isMacDockPinned(appPath),
            note: 'Para quitarlo del Dock también puedes arrastrarlo fuera.',
          },
        ],
      };
    }

    // Linux
    const menuPath = path.join(linuxApplicationsDir(), DESKTOP_FILENAME);
    const desktopPath = path.join(resolveDesktopDir('linux'), DESKTOP_FILENAME);
    const gnome = isGnomeDesktop();
    const favorites = gnome ? readGnomeFavorites() : null;
    const pinnedInDock = Boolean(
      favorites && favorites.includes(DESKTOP_FILENAME),
    );

    return {
      platform,
      launcherPath,
      iconPath,
      options: [
        {
          type: 'menu',
          label: 'Menú de aplicaciones',
          supported: true,
          installed: existsSync(menuPath),
          path: menuPath,
        },
        {
          type: 'desktop',
          label: 'Escritorio',
          supported: true,
          installed: existsSync(desktopPath),
          path: desktopPath,
        },
        {
          type: 'taskbar',
          label: 'Favoritos del dock (barra de tareas)',
          supported: gnome,
          installed: pinnedInDock,
          ...(!gnome
            ? {
                note: 'Tu escritorio no permite anclarlo automáticamente: busca Uxideoar en el menú de aplicaciones y elige «Añadir a favoritos» o «Anclar».',
              }
            : {}),
        },
      ],
    };
  }

  async apply(requested: readonly string[]): Promise<ApplyShortcutsResultDto> {
    const selected = new Set<ShortcutType>(
      requested.filter((item): item is ShortcutType =>
        VALID_TYPES.includes(item as ShortcutType),
      ),
    );
    const platform = currentPlatform();
    const warnings: string[] = [];
    const launcherPath = resolveLauncherPath(platform);

    if (selected.size > 0 && !launcherPath) {
      warnings.push(
        'No se encontró el ejecutable instalado de uxideoar-kit. Ejecuta el instalador primero.',
      );
      return { status: await this.getStatus(), warnings };
    }

    const iconPath = await ensurePersistedIcon(platform);

    if (platform === 'win32') {
      await applyWindowsShortcuts(selected, launcherPath, iconPath, warnings);
    } else if (platform === 'darwin') {
      await applyMacShortcuts(selected, launcherPath, warnings);
    } else {
      await applyLinuxShortcuts(selected, launcherPath, iconPath, warnings);
    }

    return {
      status: await this.getStatus(),
      warnings,
    };
  }

  async removeAll(): Promise<ApplyShortcutsResultDto> {
    return this.apply([]);
  }
}

export const parseShortcutTypes = (raw: string): ShortcutType[] => {
  const aliases: Record<string, ShortcutType> = {
    menu: 'menu',
    apps: 'menu',
    aplicaciones: 'menu',
    inicio: 'menu',
    desktop: 'desktop',
    escritorio: 'desktop',
    taskbar: 'taskbar',
    barra: 'taskbar',
    dock: 'taskbar',
    favoritos: 'taskbar',
  };
  const result = new Set<ShortcutType>();
  for (const part of raw.split(',')) {
    const key = part.trim().toLowerCase();
    if (!key || key === 'none' || key === 'ninguno') continue;
    const mapped = aliases[key];
    if (mapped) result.add(mapped);
  }
  return [...result];
};

const currentPlatform = (): ShortcutPlatform => {
  if (process.platform === 'win32') return 'win32';
  if (process.platform === 'darwin') return 'darwin';
  return 'linux';
};

const execQuiet = (
  cmd: string,
  args: readonly string[],
): { ok: boolean; stdout: string } => {
  try {
    const res = spawnSync(cmd, [...args], {
      encoding: 'utf8',
      timeout: 15_000,
      windowsHide: true,
    });
    return {
      ok: res.status === 0,
      stdout: (res.stdout ?? '').toString().trim(),
    };
  } catch {
    return { ok: false, stdout: '' };
  }
};

const resolveLauncherPath = (platform: ShortcutPlatform): string | null => {
  const override = process.env.UXIDEOAR_KIT_LAUNCHER?.trim();
  if (override && existsSync(override)) return override;

  const home = kitHome();
  if (platform === 'win32') {
    const candidates = [
      path.join(home, 'app', 'uxideoar-kit.cmd'),
      path.join(home, 'uxideoar-kit.cmd'),
    ];
    return candidates.find(p => existsSync(p)) ?? null;
  }

  const candidates = [
    path.join(os.homedir(), '.local', 'bin', 'uxideoar-kit'),
    path.join(home, 'app', 'uxideoar-kit'),
  ];
  return candidates.find(p => existsSync(p)) ?? null;
};

const resolveExistingIconPath = (platform: ShortcutPlatform): string | null => {
  const home = kitHome();
  const preferred =
    platform === 'win32'
      ? [
          path.join(home, 'icon.ico'),
          path.join(home, 'app', 'icon.ico'),
          path.join(home, 'icon.png'),
          path.join(home, 'app', 'icon.png'),
        ]
      : [path.join(home, 'icon.png'), path.join(home, 'app', 'icon.png')];
  return preferred.find(p => existsSync(p)) ?? null;
};

const ensurePersistedIcon = async (
  platform: ShortcutPlatform,
): Promise<string | null> => {
  const home = kitHome();
  await mkdir(home, { recursive: true });
  const pairs: Array<[string, string]> = [
    [path.join(home, 'app', 'icon.png'), path.join(home, 'icon.png')],
    [path.join(home, 'app', 'icon.ico'), path.join(home, 'icon.ico')],
    // Fallback en desarrollo dentro del repo
    [
      path.resolve(
        __dirname,
        '..',
        '..',
        '..',
        '..',
        '..',
        'product-frontend',
        'public',
        'images',
        'favicon',
        'android-chrome-512x512.png',
      ),
      path.join(home, 'icon.png'),
    ],
    [
      path.resolve(
        __dirname,
        '..',
        '..',
        '..',
        '..',
        '..',
        'product-frontend',
        'public',
        'images',
        'favicon',
        'favicon.ico',
      ),
      path.join(home, 'icon.ico'),
    ],
  ];

  for (const [src, dest] of pairs) {
    if (existsSync(src) && !existsSync(dest)) {
      await copyFile(src, dest).catch(() => undefined);
    }
  }
  return resolveExistingIconPath(platform);
};

export const linuxApplicationsDir = (): string => {
  const dataHome =
    process.env.XDG_DATA_HOME?.trim() ||
    path.join(os.homedir(), '.local', 'share');
  return path.join(dataHome, 'applications');
};

export const resolveDesktopDir = (platform: ShortcutPlatform): string => {
  const envDesktop = process.env.XDG_DESKTOP_DIR?.trim();
  if (envDesktop) {
    return envDesktop.replace(/^~(?=$|\/)/, os.homedir());
  }
  if (platform === 'linux') {
    const xdg = execQuiet('xdg-user-dir', ['DESKTOP']);
    if (xdg.ok && xdg.stdout && xdg.stdout !== os.homedir()) {
      return xdg.stdout;
    }
  }
  for (const name of ['Desktop', 'Escritorio']) {
    const candidate = path.join(os.homedir(), name);
    if (existsSync(candidate)) return candidate;
  }
  return path.join(os.homedir(), 'Desktop');
};

const quoteDesktopExec = (value: string): string =>
  `"${value.replace(/\\/g, '\\\\').replace(/"/g, '\\"').replace(/`/g, '\\`').replace(/\$/g, '\\$')}"`;

export const renderLinuxDesktopEntry = (
  launcherPath: string,
  iconPath: string | null,
): string => {
  const lines = [
    '[Desktop Entry]',
    `# ${DESKTOP_MARKER}`,
    'Type=Application',
    'Name=Uxideoar',
    'Comment=Motor local de Uxideoar para producción de video con IA',
    `Exec=${quoteDesktopExec(launcherPath)} open`,
    'Terminal=false',
    'Categories=AudioVideo;Video;Utility;',
    'StartupNotify=true',
    'StartupWMClass=Uxideoar',
  ];
  if (iconPath) {
    lines.push(`Icon=${iconPath}`);
  }
  return `${lines.join('\n')}\n`;
};

const isOwnedDesktopFile = async (filePath: string): Promise<boolean> => {
  try {
    const content = await readFile(filePath, 'utf8');
    return content.includes(DESKTOP_MARKER);
  } catch {
    return false;
  }
};

const isGnomeDesktop = (): boolean => {
  const desktop = (process.env.XDG_CURRENT_DESKTOP ?? '').toUpperCase();
  if (!desktop.includes('GNOME')) return false;
  return execQuiet('which', ['gsettings']).ok;
};

const readGnomeFavorites = (): string[] | null => {
  const res = execQuiet('gsettings', [
    'get',
    'org.gnome.shell',
    'favorite-apps',
  ]);
  if (!res.ok) return null;
  const cleaned = res.stdout.replace(/^@as\s+/, '').trim();
  const matches = [...cleaned.matchAll(/'([^']+)'/g)].map(m => m[1]);
  return matches;
};

const writeGnomeFavorites = (favorites: readonly string[]): boolean => {
  const serialized = `[${favorites.map(item => `'${item.replace(/'/g, "\\'")}'`).join(', ')}]`;
  return execQuiet('gsettings', [
    'set',
    'org.gnome.shell',
    'favorite-apps',
    serialized,
  ]).ok;
};

const applyLinuxShortcuts = async (
  selected: ReadonlySet<ShortcutType>,
  launcherPath: string | null,
  iconPath: string | null,
  warnings: string[],
): Promise<void> => {
  const appsDir = linuxApplicationsDir();
  const menuPath = path.join(appsDir, DESKTOP_FILENAME);
  const desktopDir = resolveDesktopDir('linux');
  const desktopPath = path.join(desktopDir, DESKTOP_FILENAME);
  const needsMenu = selected.has('menu') || selected.has('taskbar');

  if (needsMenu && launcherPath) {
    await mkdir(appsDir, { recursive: true });
    await writeFile(
      menuPath,
      renderLinuxDesktopEntry(launcherPath, iconPath),
      'utf8',
    );
    await chmod(menuPath, 0o755);
    execQuiet('update-desktop-database', [appsDir]);
  } else if (existsSync(menuPath) && (await isOwnedDesktopFile(menuPath))) {
    await unlink(menuPath).catch(() => undefined);
    execQuiet('update-desktop-database', [appsDir]);
  }

  if (selected.has('desktop') && launcherPath) {
    await mkdir(desktopDir, { recursive: true });
    await writeFile(
      desktopPath,
      renderLinuxDesktopEntry(launcherPath, iconPath),
      'utf8',
    );
    await chmod(desktopPath, 0o755);
    execQuiet('gio', ['set', desktopPath, 'metadata::trusted', 'true']);
  } else if (
    existsSync(desktopPath) &&
    (await isOwnedDesktopFile(desktopPath))
  ) {
    await unlink(desktopPath).catch(() => undefined);
  }

  if (isGnomeDesktop()) {
    const favorites = readGnomeFavorites();
    if (selected.has('taskbar')) {
      if (!favorites) {
        warnings.push(
          'No se pudo leer favoritos de GNOME; añádelo manualmente desde el menú de aplicaciones.',
        );
      } else if (!favorites.includes(DESKTOP_FILENAME)) {
        if (!writeGnomeFavorites([...favorites, DESKTOP_FILENAME])) {
          warnings.push(
            'GNOME rechazó anclar el icono; añádelo desde el menú de aplicaciones.',
          );
        }
      }
    } else if (favorites && favorites.includes(DESKTOP_FILENAME)) {
      writeGnomeFavorites(favorites.filter(item => item !== DESKTOP_FILENAME));
    }
  } else if (selected.has('taskbar')) {
    warnings.push(
      'Tu entorno de escritorio no permite anclar automáticamente a la barra; búscalo en el menú de aplicaciones y elige «Anclar».',
    );
  }
};

const windowsShortcutPath = (type: 'menu' | 'desktop'): string | null => {
  const folder =
    type === 'menu'
      ? "([Environment]::GetFolderPath('Programs'))"
      : "([Environment]::GetFolderPath('Desktop'))";
  const res = execQuiet('powershell', [
    '-NoProfile',
    '-NonInteractive',
    '-Command',
    `Join-Path ${folder} 'Uxideoar.lnk'`,
  ]);
  return res.ok && res.stdout
    ? (res.stdout.split(/\r?\n/).pop() ?? null)
    : null;
};

const applyWindowsShortcuts = async (
  selected: ReadonlySet<ShortcutType>,
  launcherPath: string | null,
  iconPath: string | null,
  warnings: string[],
): Promise<void> => {
  const vbsPath = path.join(kitHome(), 'uxideoar-kit-launch.vbs');
  if ((selected.has('menu') || selected.has('desktop')) && launcherPath) {
    const escaped = launcherPath.replace(/"/g, '""');
    await mkdir(kitHome(), { recursive: true });
    await writeFile(
      vbsPath,
      `' ${DESKTOP_MARKER}\r\nSet WshShell = CreateObject("WScript.Shell")\r\nWshShell.Run """${escaped}"" open", 0, False\r\n`,
      'utf8',
    );
  }

  const psQuote = (val: string): string => `'${val.replace(/'/g, "''")}'`;

  for (const type of ['menu', 'desktop'] as const) {
    const lnkPath = windowsShortcutPath(type);
    if (!lnkPath) continue;
    if (selected.has(type) && launcherPath) {
      const iconClause =
        iconPath && iconPath.toLowerCase().endsWith('.ico')
          ? `$s.IconLocation = ${psQuote(iconPath)}; `
          : '';
      const script =
        `$d = ${psQuote(lnkPath)}; ` +
        `New-Item -ItemType Directory -Force -Path (Split-Path $d) | Out-Null; ` +
        `$s = (New-Object -ComObject WScript.Shell).CreateShortcut($d); ` +
        `$s.TargetPath = 'wscript.exe'; ` +
        `$s.Arguments = ${psQuote(`"${vbsPath}"`)}; ` +
        `$s.Description = 'Uxideoar — Aplicación local'; ` +
        `${iconClause}$s.Save()`;
      const res = execQuiet('powershell', [
        '-NoProfile',
        '-NonInteractive',
        '-Command',
        script,
      ]);
      if (!res.ok) {
        warnings.push(`No se pudo crear el acceso directo (${type}).`);
      }
    } else if (existsSync(lnkPath)) {
      await unlink(lnkPath).catch(() => undefined);
    }
  }

  if (selected.has('taskbar')) {
    warnings.push(
      'Windows no permite anclar automáticamente: haz clic derecho en Uxideoar en el Menú Inicio y elige «Anclar a la barra de tareas».',
    );
  }
};

const macAppPath = (): string =>
  path.join(os.homedir(), 'Applications', 'Uxideoar.app');

const isMacDockPinned = (appPath: string): boolean => {
  const res = execQuiet('defaults', [
    'read',
    'com.apple.dock',
    'persistent-apps',
  ]);
  return res.ok && res.stdout.includes(appPath);
};

const pathExistsOrSymlink = async (target: string): Promise<boolean> => {
  try {
    await lstat(target);
    return true;
  } catch {
    return false;
  }
};

const applyMacShortcuts = async (
  selected: ReadonlySet<ShortcutType>,
  launcherPath: string | null,
  warnings: string[],
): Promise<void> => {
  const appPath = macAppPath();
  const desktopLink = path.join(resolveDesktopDir('darwin'), 'Uxideoar.app');
  const needsBundle =
    selected.has('menu') || selected.has('desktop') || selected.has('taskbar');

  if (needsBundle && launcherPath) {
    const execPath = path.join(appPath, 'Contents', 'MacOS', 'Uxideoar');
    const plistPath = path.join(appPath, 'Contents', 'Info.plist');
    await mkdir(path.dirname(execPath), { recursive: true });
    await writeFile(
      execPath,
      `#!/bin/sh\n# ${DESKTOP_MARKER}\nexec ${quoteDesktopExec(launcherPath)} open\n`,
      'utf8',
    );
    await chmod(execPath, 0o755);
    await writeFile(
      plistPath,
      `<?xml version="1.0" encoding="UTF-8"?>\n<plist version="1.0"><dict>` +
        `<key>CFBundleName</key><string>Uxideoar</string>` +
        `<key>CFBundleExecutable</key><string>Uxideoar</string>` +
        `<key>CFBundleIdentifier</key><string>com.uxideoar.kit</string>` +
        `<key>CFBundlePackageType</key><string>APPL</string>` +
        `</dict></plist>\n`,
      'utf8',
    );
  } else if (existsSync(appPath)) {
    const execPath = path.join(appPath, 'Contents', 'MacOS', 'Uxideoar');
    if (await isOwnedDesktopFile(execPath)) {
      await rm(appPath, { recursive: true, force: true }).catch(
        () => undefined,
      );
    }
  }

  if (selected.has('desktop') && launcherPath) {
    await mkdir(path.dirname(desktopLink), { recursive: true });
    if (!(await pathExistsOrSymlink(desktopLink))) {
      await symlink(appPath, desktopLink).catch(() => undefined);
    }
  } else if (await pathExistsOrSymlink(desktopLink)) {
    await unlink(desktopLink).catch(() => undefined);
  }

  if (selected.has('taskbar') && !isMacDockPinned(appPath)) {
    const entry =
      `<dict><key>tile-data</key><dict><key>file-data</key><dict>` +
      `<key>_CFURLString</key><string>${appPath}</string>` +
      `<key>_CFURLStringType</key><integer>0</integer>` +
      `</dict></dict></dict>`;
    const added = execQuiet('defaults', [
      'write',
      'com.apple.dock',
      'persistent-apps',
      '-array-add',
      entry,
    ]);
    if (added.ok) {
      execQuiet('killall', ['Dock']);
    } else {
      warnings.push(
        'No se pudo añadir al Dock automáticamente: arrastra Uxideoar desde Aplicaciones.',
      );
    }
  }
};
