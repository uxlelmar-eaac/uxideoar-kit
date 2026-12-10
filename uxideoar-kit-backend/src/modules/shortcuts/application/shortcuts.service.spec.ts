import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
  ShortcutsService,
  parseShortcutTypes,
  renderLinuxDesktopEntry,
} from './shortcuts.service';

describe('ShortcutsService', () => {
  const prevEnv = { ...process.env };
  let tempRoot: string;

  beforeEach(async () => {
    tempRoot = await mkdtemp(path.join(os.tmpdir(), 'uxideoar-shortcuts-'));
    const launcher = path.join(tempRoot, 'uxideoar-kit');
    await writeFile(launcher, '#!/bin/sh\necho ok\n', { mode: 0o755 });
    process.env.UXIDEOAR_KIT_HOME = path.join(tempRoot, 'kit-home');
    process.env.UXIDEOAR_KIT_LAUNCHER = launcher;
    process.env.XDG_DATA_HOME = path.join(tempRoot, 'xdg-data');
    process.env.XDG_DESKTOP_DIR = path.join(tempRoot, 'desktop');
    process.env.XDG_CURRENT_DESKTOP = 'TEST-NO-GNOME';
  });

  afterEach(async () => {
    process.env = { ...prevEnv };
    await rm(tempRoot, { recursive: true, force: true });
  });

  it('parsea alias en español e inglés', () => {
    expect(parseShortcutTypes('menu, escritorio, barra')).toEqual([
      'menu',
      'desktop',
      'taskbar',
    ]);
    expect(parseShortcutTypes('ninguno')).toEqual([]);
  });

  it('genera .desktop con Terminal=false y Exec apuntando a open', () => {
    const text = renderLinuxDesktopEntry(
      '/home/user/.local/bin/uxideoar-kit',
      '/home/user/.uxideoar-kit/icon.png',
    );
    expect(text).toContain('Terminal=false');
    expect(text).toContain('Name=Uxideoar');
    expect(text).toContain('Exec="/home/user/.local/bin/uxideoar-kit" open');
    expect(text).toContain('Icon=/home/user/.uxideoar-kit/icon.png');
  });

  it('crea y elimina accesos directos en menú y escritorio en Linux', async () => {
    if (process.platform !== 'linux') return;
    const service = new ShortcutsService();

    const applied = await service.apply(['menu', 'desktop']);
    expect(applied.warnings).toEqual([]);

    const menuFile = path.join(
      process.env.XDG_DATA_HOME!,
      'applications',
      'uxideoar-kit.desktop',
    );
    const desktopFile = path.join(
      process.env.XDG_DESKTOP_DIR!,
      'uxideoar-kit.desktop',
    );
    expect(existsSync(menuFile)).toBe(true);
    expect(existsSync(desktopFile)).toBe(true);
    const content = await readFile(menuFile, 'utf8');
    expect(content).toContain('Terminal=false');

    const status = await service.getStatus();
    expect(status.options.find(o => o.type === 'menu')?.installed).toBe(true);
    expect(status.options.find(o => o.type === 'desktop')?.installed).toBe(
      true,
    );

    await service.removeAll();
    expect(existsSync(menuFile)).toBe(false);
    expect(existsSync(desktopFile)).toBe(false);
  });
});
