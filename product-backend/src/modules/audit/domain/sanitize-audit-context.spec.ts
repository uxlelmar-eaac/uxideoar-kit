import { sanitizeAuditContext } from './sanitize-audit-context';

const REDACTED = '[REDACTED]';

describe('sanitizeAuditContext', () => {
  it('devuelve undefined si no hay contexto', () => {
    expect(sanitizeAuditContext(undefined)).toBeUndefined();
    expect(
      sanitizeAuditContext(null as unknown as Record<string, unknown>),
    ).toBeUndefined();
  });

  it('conserva un contexto sin secretos tal cual', () => {
    const context = { userId: 7, action: 'LOGIN', ok: true, count: 0 };
    expect(sanitizeAuditContext(context)).toEqual(context);
  });

  it.each([
    'password',
    'passwordHash',
    'secret',
    'token',
    'authorization',
    'cookie',
    'refreshToken',
    'accessToken',
  ])('redacta la clave sensible %s', key => {
    expect(sanitizeAuditContext({ [key]: 'valor-real' })).toEqual({
      [key]: REDACTED,
    });
  });

  it.each([
    'PASSWORD',
    'Password',
    'PasswordHash',
    'ACCESSTOKEN',
    'RefreshToken',
    'Authorization',
    'Cookie',
  ])('la detección es insensible a mayúsculas: %s', key => {
    expect(sanitizeAuditContext({ [key]: 'valor-real' })).toEqual({
      [key]: REDACTED,
    });
  });

  it('redacta en profundidad dentro de objetos anidados', () => {
    const result = sanitizeAuditContext({
      request: {
        headers: { authorization: 'Bearer abc', 'x-request-id': 'req-1' },
        body: { email: 'a@b.c', password: 'hunter2' },
      },
      meta: { nivel2: { nivel3: { secret: 'shhh', visible: 1 } } },
    });

    expect(result).toEqual({
      request: {
        headers: { authorization: REDACTED, 'x-request-id': 'req-1' },
        body: { email: 'a@b.c', password: REDACTED },
      },
      meta: { nivel2: { nivel3: { secret: REDACTED, visible: 1 } } },
    });
  });

  it('no deja rastro del valor original en el JSON serializado', () => {
    const serialized = JSON.stringify(
      sanitizeAuditContext({
        outer: { inner: { refreshToken: 'super-secreto-123' } },
      }),
    );
    expect(serialized).not.toContain('super-secreto-123');
  });

  it('una clave sensible se redacta aunque su valor sea un objeto entero', () => {
    const result = sanitizeAuditContext({
      token: { access: 'a', refresh: 'b' },
    });
    expect(result).toEqual({ token: REDACTED });
    expect(JSON.stringify(result)).not.toContain('"a"');
  });

  it('no muta el objeto de entrada', () => {
    const input = { password: 'hunter2', nested: { secret: 'x' } };
    const snapshot: unknown = JSON.parse(JSON.stringify(input));
    sanitizeAuditContext(input);
    expect(input).toEqual(snapshot);
  });

  it('preserva null, arrays y primitivos sin recursión', () => {
    const result = sanitizeAuditContext({
      nulo: null,
      lista: [1, 2, 3],
      texto: 'x',
      numero: 3.5,
      booleano: false,
    });
    expect(result).toEqual({
      nulo: null,
      lista: [1, 2, 3],
      texto: 'x',
      numero: 3.5,
      booleano: false,
    });
  });

  it('no redacta claves que solo CONTIENEN una palabra sensible (evita falsos positivos)', () => {
    const result = sanitizeAuditContext({
      tokenCount: 3,
      passwordChangedAt: '2026-01-01',
      hasCookie: true,
      csrfToken: 'x',
    });
    expect(result).toEqual({
      tokenCount: 3,
      passwordChangedAt: '2026-01-01',
      hasCookie: true,
      csrfToken: 'x',
    });
  });

  it('un contexto vacío devuelve un objeto vacío, no undefined', () => {
    expect(sanitizeAuditContext({})).toEqual({});
  });
});
