import { isCookieSecure } from './auth.controller';

/**
 * Política `Secure` de las cookies de sesión. El VPS (HTTPS) no define
 * COOKIE_SECURE y conserva el comportamiento por entorno; el Kit local la pone
 * en `false` para que Safari/Firefox no descarten la cookie en HTTP claro.
 */
describe('isCookieSecure', () => {
  const saved = { ...process.env };
  afterEach(() => {
    process.env = { ...saved };
  });

  it('defaults to true in production (HTTPS deployment)', () => {
    process.env.NODE_ENV = 'production';
    delete process.env.COOKIE_SECURE;
    expect(isCookieSecure()).toBe(true);
  });

  it('respects COOKIE_SECURE=false even in production (Kit local HTTP)', () => {
    process.env.NODE_ENV = 'production';
    process.env.COOKIE_SECURE = 'false';
    expect(isCookieSecure()).toBe(false);
    process.env.COOKIE_SECURE = '0';
    expect(isCookieSecure()).toBe(false);
  });

  it('respects COOKIE_SECURE=true even in development', () => {
    process.env.NODE_ENV = 'development';
    process.env.COOKIE_SECURE = 'true';
    expect(isCookieSecure()).toBe(true);
    process.env.COOKIE_SECURE = '1';
    expect(isCookieSecure()).toBe(true);
  });

  it('defaults to false outside production', () => {
    process.env.NODE_ENV = 'development';
    delete process.env.COOKIE_SECURE;
    expect(isCookieSecure()).toBe(false);
    process.env.NODE_ENV = 'test';
    expect(isCookieSecure()).toBe(false);
  });
});
