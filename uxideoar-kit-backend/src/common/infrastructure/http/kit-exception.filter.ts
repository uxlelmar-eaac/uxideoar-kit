import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
} from '@nestjs/common';
import type { Response } from 'express';
import { isKitError } from '../../domain/kit-errors';

/**
 * Filtro global: convierte `KitError` (dominio/CLI) en respuestas HTTP con
 * mensaje legible en español; los `HttpException` de Nest pasan tal cual y el
 * resto queda como 500 con el mensaje del error.
 */
@Catch()
export class KitExceptionFilter implements ExceptionFilter {
  catch(exception: unknown, host: ArgumentsHost): void {
    const response = host.switchToHttp().getResponse<Response>();

    if (exception instanceof HttpException) {
      response.status(exception.getStatus()).json({
        error: exception.message,
        status: exception.getStatus(),
      });
      return;
    }

    if (isKitError(exception)) {
      const status = kitErrorStatus(exception);
      response.status(status).json({ error: exception.message, status });
      return;
    }

    const message =
      exception instanceof Error
        ? exception.message
        : 'Error inesperado del Kit.';
    response.status(500).json({ error: message, status: 500 });
  }
}

const kitErrorStatus = (error: { code: string }): number => {
  switch (error.code) {
    case 'CANCELLED':
      return 400;
    case 'DOCTOR_FAILED':
      return 409;
    default:
      return 500;
  }
};
