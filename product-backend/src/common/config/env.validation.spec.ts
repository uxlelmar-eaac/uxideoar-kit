import { validateEnv } from './env.validation';

/**
 * Configuración base válida. `validateEnv` mezcla `process.env` con el objeto
 * recibido (este último gana), así que basta con sobrescribir el campo bajo
 * prueba.
 */
const baseEnv = (): Record<string, unknown> => ({
  NODE_ENV: 'test',
  DATABASE_URL: 'postgresql://user:pass@localhost:5432/db?schema=public',
  JWT_SECRET: 'a'.repeat(48),
  JWT_REFRESH_SECRET: 'b'.repeat(48),
  SUR_SEED_EMAIL: 'root@example.com',
  SUR_SEED_PASSWORD: 'Sup3r-Secret-Password!',
});

describe('validateEnv', () => {
  it('acepta una configuración con secretos reales', () => {
    expect(() => validateEnv(baseEnv())).not.toThrow();
  });

  it('rechaza el JWT_SECRET de relleno de .env.example pese a superar la longitud mínima', () => {
    expect(() =>
      validateEnv({
        ...baseEnv(),
        JWT_SECRET: 'cambia_esto_por_un_secreto_largo_y_aleatorio',
      }),
    ).toThrow(/JWT_SECRET/);
  });

  it('rechaza el JWT_REFRESH_SECRET de relleno', () => {
    expect(() =>
      validateEnv({
        ...baseEnv(),
        JWT_REFRESH_SECRET: 'cambia_esto_por_otro_secreto_distinto',
      }),
    ).toThrow(/JWT_REFRESH_SECRET/);
  });

  it('rechaza la contraseña de relleno del ROOT sembrado', () => {
    expect(() =>
      validateEnv({ ...baseEnv(), SUR_SEED_PASSWORD: 'ChangeMe1!Aa' }),
    ).toThrow(/SUR_SEED_PASSWORD/);
  });

  describe('prefijo SUR_SEED_* del usuario raíz', () => {
    // validateEnv copia los alias en process.env; se limpian entre pruebas.
    const SEED_KEYS = [
      'SUR_SEED_EMAIL',
      'SUR_SEED_PASSWORD',
      'SUR_SEED_USERNAME',
      'SUR_EMAIL',
      'SUR_PASSWORD',
      'SUR_USERNAME',
    ];
    const clearSeedEnv = () => SEED_KEYS.forEach(k => delete process.env[k]);
    beforeEach(clearSeedEnv);
    afterEach(clearSeedEnv);

    it('migra ROOT_SEED_* a SUR_SEED_* con aviso (configs cifrados viejos)', () => {
      const warn = jest
        .spyOn(process, 'emitWarning')
        .mockImplementation(() => {});
      const env: Record<string, unknown> = {
        ...baseEnv(),
        ROOT_SEED_EMAIL: 'root@example.com',
        ROOT_SEED_PASSWORD: 'Sup3r-Secret-Password!',
      };
      delete env.SUR_SEED_EMAIL;
      delete env.SUR_SEED_PASSWORD;
      try {
        const out = validateEnv(env);
        expect(out.SUR_SEED_EMAIL).toBe('root@example.com');
        expect(out.SUR_SEED_PASSWORD).toBe('Sup3r-Secret-Password!');
        expect(warn).toHaveBeenCalledWith(
          expect.stringMatching(/ROOT_SEED_EMAIL/),
          'DeprecationWarning',
        );
      } finally {
        warn.mockRestore();
      }
    });

    it('ignora ROOT_SEED_* si SUR_SEED_* ya está definida', () => {
      const warn = jest
        .spyOn(process, 'emitWarning')
        .mockImplementation(() => {});
      try {
        const out = validateEnv({ ...baseEnv(), ROOT_SEED_NAME: 'Viejo' });
        expect(out.SUR_SEED_NAME ?? process.env.SUR_SEED_NAME).toBeDefined();
        expect(warn).toHaveBeenCalledWith(
          expect.stringMatching(/ROOT_SEED_NAME/),
          'DeprecationWarning',
        );
      } finally {
        warn.mockRestore();
      }
    });

    it('pide SUR_SEED_EMAIL y SUR_SEED_PASSWORD si faltan', () => {
      const env = baseEnv();
      delete env.SUR_SEED_EMAIL;
      delete env.SUR_SEED_PASSWORD;
      expect(() => validateEnv(env)).toThrow(/SUR_SEED_EMAIL/);
      expect(() => validateEnv(env)).toThrow(/SUR_SEED_PASSWORD/);
    });

    it('acepta el alias antiguo SUR_EMAIL/SUR_PASSWORD con aviso', () => {
      const warn = jest
        .spyOn(process, 'emitWarning')
        .mockImplementation(() => {});
      const env = baseEnv();
      delete env.SUR_SEED_EMAIL;
      delete env.SUR_SEED_PASSWORD;
      try {
        const out = validateEnv({
          ...env,
          SUR_EMAIL: 'viejo@example.com',
          SUR_PASSWORD: 'Sup3r-Secret-Password!',
        });
        expect(out.SUR_SEED_EMAIL).toBe('viejo@example.com');
        expect(warn).toHaveBeenCalledWith(
          expect.stringContaining('SUR_SEED_EMAIL'),
          'DeprecationWarning',
        );
      } finally {
        warn.mockRestore();
      }
    });
  });

  it('rechaza secretos JWT iguales entre sí', () => {
    const shared = 'c'.repeat(48);
    expect(() =>
      validateEnv({
        ...baseEnv(),
        JWT_SECRET: shared,
        JWT_REFRESH_SECRET: shared,
      }),
    ).toThrow(/JWT_REFRESH_SECRET/);
  });

  it('rechaza un JWT_SECRET más corto que la longitud mínima', () => {
    expect(() => validateEnv({ ...baseEnv(), JWT_SECRET: 'corto' })).toThrow(
      /JWT_SECRET/,
    );
  });

  describe('AI_SECRET_KEY', () => {
    it('es obligatoria y larga en producción', () => {
      expect(() => validateEnv({ ...baseEnv(), NODE_ENV: 'production', AI_SECRET_KEY: '' })).toThrow(
        /AI_SECRET_KEY/,
      );
      expect(() =>
        validateEnv({ ...baseEnv(), NODE_ENV: 'production', AI_SECRET_KEY: 'corta-de-16-chars' }),
      ).toThrow(/AI_SECRET_KEY/);
      expect(() =>
        validateEnv({ ...baseEnv(), NODE_ENV: 'production', AI_SECRET_KEY: 'k'.repeat(48) }),
      ).not.toThrow();
    });

    it('rechaza el valor de relleno de .env.example', () => {
      expect(() =>
        validateEnv({
          ...baseEnv(),
          AI_SECRET_KEY: 'cambia_esto_por_una_llave_de_cifrado_larga_y_aleatoria',
        }),
      ).toThrow(/relleno/);
    });

    it('sigue siendo opcional fuera de producción', () => {
      expect(() => validateEnv({ ...baseEnv(), AI_SECRET_KEY: '' })).not.toThrow();
    });
  });

  it('conserva y convierte los límites del render', () => {
    const env = validateEnv({
      ...baseEnv(),
      RENDER_MAX_OPEN_JOBS_PER_USER: '2',
      RENDER_RETENTION_DAYS: '0',
      STUDIO_STORAGE_DIR: '/data/studio',
    });
    expect(env.RENDER_MAX_OPEN_JOBS_PER_USER).toBe(2);
    expect(env.RENDER_RETENTION_DAYS).toBe(0);
    expect(env.STUDIO_STORAGE_DIR).toBe('/data/studio');
    expect(() => validateEnv({ ...baseEnv(), RENDER_MAX_VIDEO_SECONDS: '-1' })).toThrow(
      /RENDER_MAX_VIDEO_SECONDS/,
    );
  });

  describe('STORAGE_DRIVER=r2', () => {
    it('exige las credenciales CLOUDFLARE_R2_*', () => {
      expect(() => validateEnv({ ...baseEnv(), STORAGE_DRIVER: 'r2' })).toThrow(
        /CLOUDFLARE_R2_ACCOUNT_ID/,
      );
    });

    it('acepta R2 completo y rechaza PUBLIC_URL de API S3', () => {
      expect(() =>
        validateEnv({
          ...baseEnv(),
          STORAGE_DRIVER: 'r2',
          CLOUDFLARE_R2_ACCOUNT_ID: 'a'.repeat(32),
          CLOUDFLARE_R2_ACCESS_KEY_ID: 'key',
          CLOUDFLARE_R2_SECRET_ACCESS_KEY: 'secret',
          CLOUDFLARE_R2_BUCKET: 'uxideoar',
          CLOUDFLARE_R2_PUBLIC_URL: 'media.uxideoar.com',
        }),
      ).not.toThrow();
      expect(() =>
        validateEnv({
          ...baseEnv(),
          STORAGE_DRIVER: 'r2',
          CLOUDFLARE_R2_ACCOUNT_ID: 'a'.repeat(32),
          CLOUDFLARE_R2_ACCESS_KEY_ID: 'key',
          CLOUDFLARE_R2_SECRET_ACCESS_KEY: 'secret',
          CLOUDFLARE_R2_BUCKET: 'uxideoar',
          CLOUDFLARE_R2_PUBLIC_URL: 'https://x.r2.cloudflarestorage.com',
        }),
      ).toThrow(/CLOUDFLARE_R2_PUBLIC_URL/);
    });
  });
});
