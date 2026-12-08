import {
  JsonWebTokenError,
  NotBeforeError,
  TokenExpiredError,
} from 'jsonwebtoken';
import { resolveHttpError } from './exception-mapping';

const PROD = { nodeEnv: 'production' } as const;

describe('resolveHttpError — JWT', () => {
  it('TokenExpiredError → 401', () => {
    const resolved = resolveHttpError(
      new TokenExpiredError('jwt expired', new Date()),
      PROD,
    );
    expect(resolved).toEqual({
      statusCode: 401,
      error: 'Unauthorized',
      message: 'Error de autenticación',
      details: null,
    });
  });

  it('JsonWebTokenError → 401', () => {
    expect(
      resolveHttpError(new JsonWebTokenError('invalid signature'), PROD)
        .statusCode,
    ).toBe(401);
  });

  it('NotBeforeError → 401', () => {
    expect(
      resolveHttpError(new NotBeforeError('jwt not active', new Date()), PROD)
        .statusCode,
    ).toBe(401);
  });

  it('reconoce el `name` exacto si jsonwebtoken está duplicado en el árbol', () => {
    const foreign = new Error('invalid token');
    foreign.name = 'TokenExpiredError';
    expect(resolveHttpError(foreign, PROD).statusCode).toBe(401);
  });

  it.each([
    'El token de invitación ya fue canjeado',
    'No se pudo generar el jwt de descarga',
    'token duplicado en la importación',
    'JWT payload inválido para el informe',
  ])(
    'un Error de negocio cuyo mensaje menciona token/jwt NO se convierte en 401: %s',
    message => {
      const resolved = resolveHttpError(new Error(message), PROD);
      expect(resolved.statusCode).toBe(500);
      expect(resolved.error).toBe('Internal Server Error');
    },
  );

  it('un objeto con `name` parecido pero distinto no pasa por JWT', () => {
    const foreign = new Error('x');
    foreign.name = 'MyTokenExpiredError';
    expect(resolveHttpError(foreign, PROD).statusCode).toBe(500);
  });
});
