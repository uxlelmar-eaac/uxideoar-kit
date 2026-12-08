export type HealthStatusValue = 'ok' | 'degraded';

export interface HealthStatus {
  readonly status: HealthStatusValue;
  readonly databaseUp: boolean;
  /** Código HTTP que debe devolver el endpoint para este estado. */
  readonly httpStatus: 200 | 503;
}

/**
 * Un servicio sin base de datos NO está sano: debe responder 503 para que el
 * healthcheck de Docker y los balanceadores lo saquen de rotación. Antes se
 * devolvía siempre 200 con `status: 'degraded'`, que ningún balanceador mira.
 */
export function buildHealthStatus(databaseUp: boolean): HealthStatus {
  return {
    status: databaseUp ? 'ok' : 'degraded',
    databaseUp,
    httpStatus: databaseUp ? 200 : 503,
  };
}
