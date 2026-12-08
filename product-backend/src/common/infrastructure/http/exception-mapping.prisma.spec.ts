import { resolveHttpError } from './exception-mapping';

const PROD = { nodeEnv: 'production' } as const;
const DEV = { nodeEnv: 'development' } as const;

/**
 * Doble de `PrismaClientKnownRequestError`. Se construye a mano a propósito:
 * el cliente de Prisma es código generado y este mapeo debe poder testearse sin
 * `prisma generate`. El `name` es exactamente el que emite el cliente real.
 */
function prismaKnownError(
  code: string,
  meta?: Record<string, unknown>,
): Error & { code: string; meta?: Record<string, unknown> } {
  const error = new Error(`Prisma error ${code}`) as Error & {
    code: string;
    meta?: Record<string, unknown>;
  };
  error.name = 'PrismaClientKnownRequestError';
  error.code = code;
  error.meta = meta;
  return error;
}

function prismaClientError(name: string): Error {
  const error = new Error('detalle interno con el schema completo');
  error.name = name;
  return error;
}

describe('resolveHttpError — Prisma', () => {
  describe('códigos conocidos', () => {
    it('P2002 → 409 nombrando los campos de meta.target', () => {
      const resolved = resolveHttpError(
        prismaKnownError('P2002', { target: ['email'] }),
        PROD,
      );
      expect(resolved.statusCode).toBe(409);
      expect(resolved.error).toBe('Conflict');
      expect(resolved.message).toContain('email');
      expect(resolved.details).toEqual({ fields: ['email'] });
    });

    it('P2002 con varios campos los lista todos', () => {
      const resolved = resolveHttpError(
        prismaKnownError('P2002', { target: ['email', 'username'] }),
        PROD,
      );
      expect(resolved.statusCode).toBe(409);
      expect(resolved.message).toContain('email, username');
      expect(resolved.details).toEqual({ fields: ['email', 'username'] });
    });

    it('P2002 con meta.target como string (drivers que no lo mandan en array)', () => {
      const resolved = resolveHttpError(
        prismaKnownError('P2002', { target: 'email' }),
        PROD,
      );
      expect(resolved.statusCode).toBe(409);
      expect(resolved.details).toEqual({ fields: ['email'] });
    });

    it('P2002 sin meta sigue siendo 409, con mensaje genérico y details null', () => {
      const resolved = resolveHttpError(prismaKnownError('P2002'), PROD);
      expect(resolved.statusCode).toBe(409);
      expect(resolved.details).toBeNull();
      expect(resolved.message).toBe('Ya existe un registro con esos datos');
    });

    it('P2025 → 404', () => {
      const resolved = resolveHttpError(prismaKnownError('P2025'), PROD);
      expect(resolved).toEqual({
        statusCode: 404,
        error: 'Not Found',
        message: 'El registro solicitado no existe',
        details: null,
      });
    });

    it('P2001 → 404 (registro del where inexistente)', () => {
      expect(resolveHttpError(prismaKnownError('P2001'), PROD).statusCode).toBe(
        404,
      );
    });

    it('P2003 → 409 con el campo de meta.field_name', () => {
      const resolved = resolveHttpError(
        prismaKnownError('P2003', { field_name: 'userId' }),
        PROD,
      );
      expect(resolved.statusCode).toBe(409);
      expect(resolved.error).toBe('Conflict');
      expect(resolved.message).toContain('userId');
      expect(resolved.details).toEqual({ fields: ['userId'] });
    });

    it('P2014 → 409 (relación obligatoria)', () => {
      const resolved = resolveHttpError(prismaKnownError('P2014'), PROD);
      expect(resolved.statusCode).toBe(409);
      expect(resolved.error).toBe('Conflict');
    });

    it('P2000 → 400 (valor demasiado largo) nombrando la columna', () => {
      const resolved = resolveHttpError(
        prismaKnownError('P2000', { column_name: 'name' }),
        PROD,
      );
      expect(resolved.statusCode).toBe(400);
      expect(resolved.error).toBe('Bad Request');
      expect(resolved.message).toContain('name');
    });

    it('P2011 → 400 (NOT NULL) nombrando el campo', () => {
      const resolved = resolveHttpError(
        prismaKnownError('P2011', { target: ['email'] }),
        PROD,
      );
      expect(resolved.statusCode).toBe(400);
      expect(resolved.message).toContain('email');
    });

    it('P2020 → 400 (valor fuera de rango)', () => {
      expect(resolveHttpError(prismaKnownError('P2020'), PROD).statusCode).toBe(
        400,
      );
    });
  });

  describe('códigos desconocidos no filtran detalles internos', () => {
    it.each(['P1001', 'P2010', 'P3005', 'P9999'])(
      '%s → 500 con mensaje genérico y sin details',
      code => {
        const resolved = resolveHttpError(
          prismaKnownError(code, { target: ['tabla_interna'] }),
          DEV,
        );
        expect(resolved.statusCode).toBe(500);
        expect(resolved.error).toBe('Internal Server Error');
        expect(resolved.message).toBe('Error interno de base de datos');
        expect(resolved.details).toBeNull();
      },
    );

    it('no expone el mensaje crudo de Prisma ni en desarrollo', () => {
      const error = prismaKnownError('P1017');
      error.message = 'Server has closed the connection at db-prod-01:5432';
      const resolved = resolveHttpError(error, DEV);
      expect(resolved.message).not.toContain('db-prod-01');
      expect(JSON.stringify(resolved)).not.toContain('5432');
    });
  });

  describe('otros errores del cliente', () => {
    it('PrismaClientValidationError → 400 sin exponer el schema', () => {
      const resolved = resolveHttpError(
        prismaClientError('PrismaClientValidationError'),
        DEV,
      );
      expect(resolved.statusCode).toBe(400);
      expect(resolved.error).toBe('Bad Request');
      expect(resolved.details).toBeNull();
      expect(resolved.message).not.toContain('schema');
    });

    it.each(['PrismaClientInitializationError', 'PrismaClientRustPanicError'])(
      '%s → 503',
      name => {
        const resolved = resolveHttpError(prismaClientError(name), PROD);
        expect(resolved.statusCode).toBe(503);
        expect(resolved.error).toBe('Service Unavailable');
      },
    );

    it('cualquier otro PrismaClient* → 500 genérico', () => {
      const resolved = resolveHttpError(
        prismaClientError('PrismaClientUnknownRequestError'),
        PROD,
      );
      expect(resolved.statusCode).toBe(500);
      expect(resolved.message).toBe('Error interno de base de datos');
    });
  });

  describe('regresión: un error de Node con .code NO es un error de base de datos', () => {
    it.each(['ENOENT', 'ECONNREFUSED', 'ETIMEDOUT', 'EACCES'])(
      '%s cae en el 500 genérico, no en el mapeo de Prisma',
      code => {
        const error = new Error('connect failed') as Error & { code: string };
        error.code = code;
        const resolved = resolveHttpError(error, PROD);
        expect(resolved.statusCode).toBe(500);
        expect(resolved.message).toBe('Error interno del servidor');
        expect(resolved.message).not.toBe('Error interno de base de datos');
      },
    );

    it('un `code` con forma "P" + texto tampoco se toma por código Prisma', () => {
      const error = new Error('fallo de negocio') as Error & { code: string };
      error.code = 'PAYMENT_DECLINED';
      expect(resolveHttpError(error, PROD).message).toBe(
        'Error interno del servidor',
      );
    });

    it('un `code` con 3 o 5 dígitos no cumple el formato P\\d{4}', () => {
      const short = new Error('x') as Error & { code: string };
      short.code = 'P200';
      const long = new Error('x') as Error & { code: string };
      long.code = 'P20025';
      expect(resolveHttpError(short, PROD).message).toBe(
        'Error interno del servidor',
      );
      expect(resolveHttpError(long, PROD).message).toBe(
        'Error interno del servidor',
      );
    });

    it('pero un P2002 sin `name` de Prisma sí se reconoce por el formato del código', () => {
      const error = new Error('unique violation') as Error & { code: string };
      error.code = 'P2002';
      expect(resolveHttpError(error, PROD).statusCode).toBe(409);
    });
  });
});
