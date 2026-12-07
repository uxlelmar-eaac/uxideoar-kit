import {
  kitBackupsDir,
  kitConfigFile,
  kitEnvFile,
  kitHome,
  kitLogsDir,
  kitLockFile,
  kitSessionTokenFile,
} from './kit-paths';

/** El override `UXIDEOAR_KIT_HOME` manda (pruebas/CI); defaults por plataforma. */
describe('kit-paths', () => {
  const saved = { ...process.env };

  afterEach(() => {
    process.env = { ...saved };
  });

  it('respeta UXIDEOAR_KIT_HOME para todas las rutas del Kit', () => {
    process.env.UXIDEOAR_KIT_HOME = '/tmp/kit-prueba';
    expect(kitHome()).toBe('/tmp/kit-prueba');
    expect(kitEnvFile()).toBe('/tmp/kit-prueba/.env');
    expect(kitConfigFile()).toBe('/tmp/kit-prueba/kit.config.json');
    expect(kitBackupsDir()).toBe('/tmp/kit-prueba/backups');
    expect(kitLogsDir()).toBe('/tmp/kit-prueba/logs');
    expect(kitLockFile()).toBe('/tmp/kit-prueba/.operation.lock');
    expect(kitSessionTokenFile()).toBe('/tmp/kit-prueba/.session-token');
  });

  it('en Linux/macOS el default es ~/.uxideoar-kit', () => {
    delete process.env.UXIDEOAR_KIT_HOME;
    const originalPlatform = process.platform;
    Object.defineProperty(process, 'platform', { value: 'linux' });
    try {
      expect(kitHome()).toMatch(/\.uxideoar-kit$/);
    } finally {
      Object.defineProperty(process, 'platform', { value: originalPlatform });
    }
  });

  it('en Windows el default es %APPDATA%\\UxideoarKit', () => {
    delete process.env.UXIDEOAR_KIT_HOME;
    const originalPlatform = process.platform;
    Object.defineProperty(process, 'platform', { value: 'win32' });
    try {
      expect(kitHome()).toMatch(/[\\/]UxideoarKit$/);
    } finally {
      Object.defineProperty(process, 'platform', { value: originalPlatform });
    }
  });
});
