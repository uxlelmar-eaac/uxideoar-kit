/** Punto único de entrada de la infraestructura HTTP transversal. */

export { AllExceptionsFilter } from './all-exceptions.filter';
export type { ErrorResponse } from './all-exceptions.filter';
export { CommonHttpModule } from './common-http.module';
export { resolveHttpError } from './exception-mapping';
export type {
  ApiErrorResponse,
  ResolvedHttpError,
  ResolveHttpErrorOptions,
} from './exception-mapping';
export {
  generateRequestId,
  getRequestContext,
  getRequestId,
  normalizeInboundRequestId,
  REQUEST_ID_HEADER,
  runWithRequestContext,
} from './request-context';
export type { RequestContext } from './request-context';
export { RequestContextMiddleware } from './request-context.middleware';
export type { RequestWithRequestId } from './request-context.middleware';
