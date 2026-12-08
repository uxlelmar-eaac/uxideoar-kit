import {
  BadRequestException,
  HttpException,
  HttpStatus,
  NotFoundException,
  ConflictException,
} from '@nestjs/common';
import { resolveHttpError } from './exception-mapping';

const PROD = { nodeEnv: 'production' } as const;
const DEV = { nodeEnv: 'development' } as const;

describe('resolveHttpError — HttpException y genéricos', () => {
  describe('HttpException de Nest', () => {
    it('respeta status, mensaje y etiqueta de una ConflictException', () => {
      const resolved = resolveHttpError(
        new ConflictException('El email ya está en uso'),
        PROD,
      );
      expect(resolved).toMatchObject({
        statusCode: 409,
        error: 'Conflict',
        message: 'El email ya está en uso',
      });
    });

    it('toma el primer mensaje cuando el ValidationPipe manda un array', () => {
      const exception = new BadRequestException({
        message: ['email must be an email', 'password too short'],
        error: 'Bad Request',
        statusCode: 400,
      });
      const resolved = resolveHttpError(exception, PROD);
      expect(resolved.statusCode).toBe(400);
      expect(resolved.message).toBe('email must be an email');
      expect(resolved.details).toEqual([
        'email must be an email',
        'password too short',
      ]);
    });

    it('usa una etiqueta genérica para códigos HTTP no catalogados', () => {
      const resolved = resolveHttpError(
        new HttpException('pago requerido', 402),
        PROD,
      );
      expect(resolved.statusCode).toBe(402);
      expect(resolved.error).toBe('HTTP Error');
    });

    it('acepta un HttpException cuyo cuerpo es un string plano', () => {
      const resolved = resolveHttpError(
        new HttpException('texto plano', HttpStatus.FORBIDDEN),
        PROD,
      );
      expect(resolved).toMatchObject({
        statusCode: 403,
        error: 'Forbidden',
        message: 'texto plano',
      });
    });

    it('tiene prioridad sobre cualquier otra clasificación', () => {
      // Una NotFoundException nunca debe reinterpretarse como error de Prisma
      // ni de JWT aunque su mensaje lo sugiera.
      const resolved = resolveHttpError(
        new NotFoundException('no existe el token solicitado'),
        PROD,
      );
      expect(resolved.statusCode).toBe(404);
      expect(resolved.error).toBe('Not Found');
    });
  });

  describe('ValidationError de class-validator fuera del pipe', () => {
    it('→ 400 y solo expone el detalle fuera de producción', () => {
      const validationError = { name: 'ValidationError', property: 'email' };
      const inProd = resolveHttpError(validationError, PROD);
      const inDev = resolveHttpError(validationError, DEV);

      expect(inProd.statusCode).toBe(400);
      expect(inProd.details).toBeNull();
      expect(inDev.details).toBe(validationError);
    });

    it('trata `test` como entorno no productivo', () => {
      const resolved = resolveHttpError(
        { name: 'ValidationError' },
        { nodeEnv: 'test' },
      );
      expect(resolved.details).toEqual({ name: 'ValidationError' });
    });
  });

  describe('errores genéricos', () => {
    it('un Error cualquiera → 500 y el stack solo se filtra fuera de producción', () => {
      const error = new Error('boom');
      expect(resolveHttpError(error, PROD).details).toBeNull();
      expect(resolveHttpError(error, DEV).details).toBe(error.stack);
    });

    it('nodeEnv undefined se trata como producción (no filtra stack)', () => {
      expect(
        resolveHttpError(new Error('boom'), { nodeEnv: undefined }).details,
      ).toBeNull();
    });

    it.each([
      ['string lanzado', 'algo ha ido mal'],
      ['número lanzado', 42],
      ['null lanzado', null],
      ['undefined lanzado', undefined],
      ['objeto plano lanzado', { foo: 'bar' }],
    ])('%s → 500 "Error desconocido" sin details', (_label, thrown) => {
      const resolved = resolveHttpError(thrown, DEV);
      expect(resolved).toEqual({
        statusCode: 500,
        error: 'Internal Server Error',
        message: 'Error desconocido',
        details: null,
      });
    });
  });
});
