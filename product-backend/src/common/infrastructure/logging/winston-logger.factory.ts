import { createLogger, format, Logger, transports } from 'winston';
import type Transport from 'winston-transport';
import { resolveLogLevel } from '../../config/log-level';
import { getRequestId } from '../http/request-context';

/**
 * Formato legible para desarrollo. En producción NO se usa: allí los logs son
 * JSON estructurado a stdout para que el runtime (Docker/K8s) los recoja y
 * cualquier agregador (Loki, CloudWatch, Datadog…) los parsee sin regex.
 */
function formatValue(value: unknown): string {
  if (typeof value === 'string') return value;
  if (typeof value === 'object' && value !== null) {
    try {
      return JSON.stringify(value);
    } catch {
      return '[Unserializable]';
    }
  }
  return String(value);
}

function buildTextFormat() {
  return format.printf(log => {
    const { timestamp, level, message, context, requestId, ...rest } =
      log as Record<string, unknown> & {
        timestamp: string;
        level: string;
        message: unknown;
      };

    const msg =
      typeof message === 'object' && message !== null
        ? JSON.stringify(message)
        : String(message);

    const ctx = context ? ` [${formatValue(context)}]` : '';
    const rid = requestId ? ` [requestId:${formatValue(requestId)}]` : '';
    const extraKeys = Object.keys(rest).filter(k => k !== 'splat');
    const extra = extraKeys.length
      ? ` ${JSON.stringify(Object.fromEntries(extraKeys.map(k => [k, rest[k]])))}`
      : '';

    return `${timestamp} -- [${level}]${ctx}${rid} -- ${msg}${extra}`;
  });
}

function buildDateFormat() {
  return format.timestamp();
}

/**
 * Inyecta el `requestId` del `AsyncLocalStorage` en cada línea de log cuando la
 * ejecución ocurre dentro de una petición HTTP. Si el llamador ya puso uno
 * explícitamente, se respeta.
 */
const requestIdFormat = format(info => {
  if (info.requestId == null) {
    const requestId = getRequestId();
    if (requestId) {
      info.requestId = requestId;
    }
  }
  return info;
});

function buildTransports(params: {
  isProduction: boolean;
  logLevel: string;
}): Transport[] {
  const { isProduction, logLevel } = params;

  // Producción: SIEMPRE JSON a stdout. Sin transporte a fichero: en contenedores
  // los ficheros se pierden al recrear el contenedor, llenan la capa de escritura
  // y no los ve ningún agregador. El runtime ya captura stdout/stderr.
  if (isProduction) {
    return [
      new transports.Console({
        level: logLevel,
        format: format.combine(
          buildDateFormat(),
          requestIdFormat(),
          format.errors({ stack: true }),
          format.json(),
        ),
      }),
    ];
  }

  return [
    new transports.Console({
      level: logLevel,
      format: format.combine(
        format.colorize({ all: true }),
        buildDateFormat(),
        requestIdFormat(),
        format.errors({ stack: true }),
        buildTextFormat(),
      ),
    }),
  ];
}

export function createApplicationWinstonLogger(): Logger {
  const isProduction = process.env.NODE_ENV === 'production';
  const logLevel = resolveLogLevel();

  return createLogger({
    level: logLevel,
    // El formato real vive en cada transporte; aquí solo la marca de tiempo base.
    format: format.combine(buildDateFormat(), requestIdFormat()),
    transports: buildTransports({ isProduction, logLevel }),
  });
}
