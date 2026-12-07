import { mkdtemp, readFile, rm, stat } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { EnsureKitEnvUseCase } from './ensure-kit-env.use-case';
import { parseDotEnv } from '../../../common/config/dot-env-file';
import { kitEnvFile } from '../../../common/config/kit-paths';

/**
 * La regla crítica del Kit: NUNCA sobrescribir secretos existentes
 * (especialmente AI_SECRET_KEY, cuyo cambio inutiliza las llaves de IA
 * guardadas por los usuarios).
 */
describe('EnsureKitEnvUseCase', () => {
  let kitHomeDir: string;
  const saved = { ...process.env };

  beforeEach(async () => {
    kitHomeDir = await mkdtemp(path.join(tmpdir(), 'kit-env-'));
    process.env.UXIDEOAR_KIT_HOME = kitHomeDir;
    delete process.env.KIT_UI_PORT;
    delete process.env.KIT_BIND_HOST;
  });

  afterEach(async () => {
    process.env = { ...saved };
    await rm(kitHomeDir, { recursive: true, force: true });
  });

  it('crea el .env completo en el primer arranque y devuelve las credenciales del ROOT', async () => {
    const result = await new EnsureKitEnvUseCase().execute([]);

    expect(result.created).toBe(true);
    expect(result.initialRootCredentials?.email).toBe('admin@uxideoar.local');
    expect(result.initialRootCredentials?.password).toMatch(
      /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[!@#$%^&*()_+\-=[\]{};':"\\|,.<>/?]).{8,}$/,
    );

    const env = parseDotEnv(await readFile(kitEnvFile(), 'utf8'));
    expect(env.JWT_SECRET).toMatch(/^[0-9a-f]{64}$/);
    expect(env.JWT_REFRESH_SECRET).toMatch(/^[0-9a-f]{64}$/);
    expect(env.JWT_SECRET).not.toBe(env.JWT_REFRESH_SECRET);
    expect(env.AI_SECRET_KEY).toMatch(/^[0-9a-f]{96}$/);
    expect(env.POSTGRES_PASSWORD).not.toBe('');
    expect(env.DATABASE_URL).toContain('@db:5432/uxideoar?schema=public');
    expect(env.COOKIE_SECURE).toBe('false');
    expect(env.LOCAL_HTTP_MODE).toBe('true');
    expect(env.MOTION_RENDERER_URL).toBe('');

    if (process.platform !== 'win32') {
      const info = await stat(kitEnvFile());
      expect(info.mode & 0o777).toBe(0o600);
    }
  });

  it('en el segundo arranque NUNCA cambia los secretos existentes', async () => {
    const useCase = new EnsureKitEnvUseCase();
    await useCase.execute([]);
    const before = parseDotEnv(await readFile(kitEnvFile(), 'utf8'));

    const second = await useCase.execute([]);

    expect(second.created).toBe(false);
    expect(second.initialRootCredentials).toBeUndefined();
    const after = parseDotEnv(await readFile(kitEnvFile(), 'utf8'));
    for (const key of [
      'AI_SECRET_KEY',
      'JWT_SECRET',
      'JWT_REFRESH_SECRET',
      'POSTGRES_PASSWORD',
      'SUR_SEED_PASSWORD',
    ]) {
      expect(after[key]).toBe(before[key]);
    }
  });

  it('activar un perfil escribe su URL interna y genera su token; apagarlo vacía la URL', async () => {
    const useCase = new EnsureKitEnvUseCase();
    await useCase.execute([]);
    const before = parseDotEnv(await readFile(kitEnvFile(), 'utf8'));

    await useCase.execute(['motion', 'voz']);
    const active = parseDotEnv(await readFile(kitEnvFile(), 'utf8'));
    expect(active.MOTION_RENDERER_URL).toBe('http://motion:4100');
    expect(active.MOTION_RENDERER_TOKEN).toMatch(/^[0-9a-f]{48}$/);
    expect(active.VOICE_CLONE_URL).toBe('http://voice-clone:4400');
    expect(active.VOICE_CLONE_TOKEN).toMatch(/^[0-9a-f]{48}$/);
    expect(active.MANIM_RENDERER_URL).toBe('');

    await useCase.execute([]);
    const off = parseDotEnv(await readFile(kitEnvFile(), 'utf8'));
    expect(off.MOTION_RENDERER_URL).toBe('');
    // El token queda (no se regenera al reactivar): solo la URL manda.
    expect(off.MOTION_RENDERER_TOKEN).toBe(active.MOTION_RENDERER_TOKEN);
    expect(before.SUR_SEED_PASSWORD).toBe(off.SUR_SEED_PASSWORD);
  });

  it('sincroniza los puertos/URLs públicos sin tocar secretos', async () => {
    const useCase = new EnsureKitEnvUseCase();
    await useCase.execute([]);
    const before = parseDotEnv(await readFile(kitEnvFile(), 'utf8'));

    process.env.KIT_UI_PORT = '4090';
    process.env.KIT_BIND_HOST = '0.0.0.0';
    await useCase.execute([]);

    const after = parseDotEnv(await readFile(kitEnvFile(), 'utf8'));
    expect(after.KIT_UI_PORT).toBe('4090');
    expect(after.PUBLIC_URL).toBe('http://0.0.0.0:4090');
    expect(after.ALLOWED_ORIGINS).toContain('http://0.0.0.0:4090');
    expect(after.JWT_SECRET).toBe(before.JWT_SECRET);
  });
});
