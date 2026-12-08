import { ArgumentsHost, Catch, ExceptionFilter, Logger } from '@nestjs/common';
import { Request, Response } from 'express';
import type { ApiErrorResponse } from './exception-mapping';
import { resolveHttpError } from './exception-mapping';
import {
  generateRequestId,
  getRequestId,
  REQUEST_ID_HEADER,
} from './request-context';
import type { RequestWithRequestId } from './request-context.middleware';

/**
 * Alias histórico del contrato de error. La forma canónica y documentada es
 * `ApiErrorResponse` (ver `exception-mapping.ts`).
 */
export type ErrorResponse = ApiErrorResponse;

@Catch()
export class AllExceptionsFilter implements ExceptionFilter {
  private readonly logger = new Logger(AllExceptionsFilter.name);

  catch(exception: unknown, host: ArgumentsHost): void {
    const ctx = host.switchToHttp();
    const response = ctx.getResponse<Response>();
    const request = ctx.getRequest<RequestWithRequestId>();

    // El id de correlación lo fija `RequestContextMiddleware`. Aquí solo se lee.
    // El fallback cubre errores lanzados antes del middleware (o fuera de HTTP).
    const requestId =
      getRequestId() ?? request.requestId ?? generateRequestId();

    const { statusCode, message, error, details } = resolveHttpError(
      exception,
      { nodeEnv: process.env.NODE_ENV },
    );

    const errorResponse: ApiErrorResponse = {
      statusCode,
      error,
      message,
      requestId,
      timestamp: new Date().toISOString(),
      path: request.url,
      method: request.method,
      details: details ?? null,
    };

    this.logError(exception, request, errorResponse);

    // La cabecera se mantiene aunque el error se produzca antes del middleware.
    if (!response.headersSent) {
      response.setHeader(REQUEST_ID_HEADER, requestId);
    }

    response.status(statusCode).json(errorResponse);
  }

  private logError(
    exception: unknown,
    request: Request,
    errorResponse: ApiErrorResponse,
  ): void {
    const prefix = `[requestId:${errorResponse.requestId}] ${request.method} ${request.url} -> ${errorResponse.statusCode} ${errorResponse.message}`;

    if (errorResponse.statusCode >= 500) {
      this.logger.error(
        prefix,
        exception instanceof Error ? exception.stack : undefined,
      );
      return;
    }

    const logData = {
      requestId: errorResponse.requestId,
      method: request.method,
      url: request.url,
      userAgent: request.get('User-Agent'),
      ip: request.ip,
      userId: this.getUserIdFromRequest(request),
      statusCode: errorResponse.statusCode,
      error: errorResponse.error,
      message: errorResponse.message,
    };

    this.logger.warn(`${prefix} ${JSON.stringify(logData)}`);
  }

  private getUserIdFromRequest(request: Request): string {
    const user = (request as unknown as Record<string, unknown>).user;
    if (user && typeof user === 'object' && 'id' in user) {
      return String(user.id);
    }
    if (user && typeof user === 'object' && 'sub' in user) {
      return String(user.sub);
    }
    return 'anonymous';
  }
}
