import { Injectable, NestMiddleware } from '@nestjs/common';
import type { NextFunction, Request, Response } from 'express';
import {
  generateRequestId,
  normalizeInboundRequestId,
  REQUEST_ID_HEADER,
  runWithRequestContext,
} from './request-context';

/** `req` enriquecido con el id de correlación de la petición. */
export interface RequestWithRequestId extends Request {
  requestId?: string;
}

/**
 * Middleware de correlación de peticiones.
 *
 * - Reutiliza el `x-request-id` entrante si es válido (trazas end-to-end desde
 *   el proxy/front); si no, genera uno nuevo.
 * - Lo adjunta a `req.requestId` y lo devuelve en la cabecera de respuesta.
 * - Abre un `AsyncLocalStorage` para que el logger y el filtro de excepciones
 *   lo lean sin recibirlo por parámetro.
 *
 * Registro: se aplica automáticamente al importar `CommonHttpModule` en `AppModule`.
 */
@Injectable()
export class RequestContextMiddleware implements NestMiddleware {
  use(req: RequestWithRequestId, res: Response, next: NextFunction): void {
    const requestId =
      normalizeInboundRequestId(req.headers[REQUEST_ID_HEADER]) ??
      generateRequestId();

    req.requestId = requestId;
    res.setHeader(REQUEST_ID_HEADER, requestId);

    runWithRequestContext({ requestId, startedAt: Date.now() }, () => {
      next();
    });
  }
}
