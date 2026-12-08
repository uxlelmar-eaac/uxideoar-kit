import { buildHealthStatus } from './health-status';

describe('buildHealthStatus', () => {
  it('con la BD arriba: ok y 200', () => {
    expect(buildHealthStatus(true)).toEqual({
      status: 'ok',
      databaseUp: true,
      httpStatus: 200,
    });
  });

  it('REGRESIÓN: sin BD devuelve 503, no 200', () => {
    // Antes se devolvía 200 con `status: "degraded"`; ningún balanceador mira
    // el cuerpo, así que la instancia rota seguía recibiendo tráfico.
    const status = buildHealthStatus(false);
    expect(status.httpStatus).toBe(503);
    expect(status.httpStatus).not.toBe(200);
    expect(status.status).toBe('degraded');
    expect(status.databaseUp).toBe(false);
  });

  it('el estado siempre es coherente con el código HTTP', () => {
    for (const up of [true, false]) {
      const status = buildHealthStatus(up);
      expect(status.status === 'ok').toBe(status.httpStatus === 200);
      expect(status.databaseUp).toBe(up);
    }
  });
});
