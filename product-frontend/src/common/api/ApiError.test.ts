import { describe, expect, it, vi } from 'vitest';
import {
  ApiError,
  REQUEST_ID_HEADER,
  apiErrorFromResponse,
  apiNetworkError,
  describeApiError,
  getErrorMessage,
  getErrorRequestId,
  isAbortError,
  isApiError,
  shouldRetryRequest,
} from './ApiError';

/** Response mínima: solo se usan `status` y `headers.get`. */
function makeResponse(status: number, headers: Record<string, string> = {}) {
  return {
    status,
    headers: { get: (name: string) => headers[name.toLowerCase()] ?? null },
  } as unknown as Response;
}

/** Cuerpo de error tal y como lo emite `exception-mapping.ts` del backend. */
const BACKEND_BODY = {
  statusCode: 409,
  error: 'Conflict',
  message: 'Ya existe un registro con ese valor en: email',
  requestId: 'req_abc',
  timestamp: '2026-01-01T00:00:00.000Z',
  path: '/users',
  method: 'POST',
  details: { fields: ['email'] },
};

describe('apiErrorFromResponse — construcción desde el shape del backend', () => {
  it('mapea todos los campos del contrato', () => {
    const error = apiErrorFromResponse(makeResponse(409), BACKEND_BODY);

    expect(error).toBeInstanceOf(ApiError);
    expect(error.name).toBe('ApiError');
    expect(error.statusCode).toBe(409);
    expect(error.error).toBe('Conflict');
    expect(error.message).toBe(BACKEND_BODY.message);
    expect(error.requestId).toBe('req_abc');
    expect(error.details).toEqual({ fields: ['email'] });
    expect(error.path).toBe('/users');
  });

  it('une un `message` en array (ValidationPipe) en una sola frase', () => {
    const error = apiErrorFromResponse(makeResponse(400), {
      statusCode: 400,
      message: ['email must be an email', 'password too short'],
    });
    expect(error.message).toBe('email must be an email. password too short');
  });

  it('cae al status HTTP si el cuerpo no trae statusCode', () => {
    expect(apiErrorFromResponse(makeResponse(503), {}).statusCode).toBe(503);
  });

  it('toma el requestId de la cabecera si no viene en el cuerpo', () => {
    const error = apiErrorFromResponse(
      makeResponse(500, { [REQUEST_ID_HEADER]: 'req_cabecera' }),
      {},
    );
    expect(error.requestId).toBe('req_cabecera');
  });

  it('el requestId del cuerpo gana al de la cabecera', () => {
    const error = apiErrorFromResponse(
      makeResponse(500, { [REQUEST_ID_HEADER]: 'req_cabecera' }),
      { requestId: 'req_cuerpo' },
    );
    expect(error.requestId).toBe('req_cuerpo');
  });

  it('rellena una etiqueta por defecto si el proxy no la envía (502 de nginx)', () => {
    expect(apiErrorFromResponse(makeResponse(404), null).error).toBe('Not Found');
    expect(apiErrorFromResponse(makeResponse(418), null).error).toBe('Error');
  });

  it('usa un mensaje explicativo para el usuario cuando el backend no manda ninguno', () => {
    expect(apiErrorFromResponse(makeResponse(401), {}).message).toMatch(
      /sesión ha caducado/i,
    );
    expect(apiErrorFromResponse(makeResponse(403), {}).message).toMatch(
      /permisos/i,
    );
    expect(apiErrorFromResponse(makeResponse(418), {}).message).toBe('Error 418');
  });

  it.each([null, undefined, 'texto plano', 42, []])(
    'no lanza aunque el cuerpo sea %p',
    body => {
      expect(() => apiErrorFromResponse(makeResponse(500), body)).not.toThrow();
    },
  );

  describe('retry-after en 429', () => {
    it('lee los segundos de la cabecera', () => {
      const error = apiErrorFromResponse(
        makeResponse(429, { 'retry-after': '120' }),
        { statusCode: 429 },
      );
      expect(error.retryAfterSeconds).toBe(120);
      expect(error.isRateLimited).toBe(true);
    });

    it('acepta también una fecha HTTP', () => {
      vi.spyOn(Date, 'now').mockReturnValue(Date.UTC(2026, 0, 1, 0, 0, 0));
      const error = apiErrorFromResponse(
        makeResponse(429, {
          'retry-after': new Date(Date.UTC(2026, 0, 1, 0, 1, 0)).toUTCString(),
        }),
        { statusCode: 429 },
      );
      expect(error.retryAfterSeconds).toBe(60);
    });

    it('devuelve null si la cabecera falta o es basura', () => {
      expect(
        apiErrorFromResponse(makeResponse(429), { statusCode: 429 })
          .retryAfterSeconds,
      ).toBeNull();
      expect(
        apiErrorFromResponse(makeResponse(429, { 'retry-after': 'pronto' }), {
          statusCode: 429,
        }).retryAfterSeconds,
      ).toBeNull();
    });

    it('solo se calcula en 429', () => {
      expect(
        apiErrorFromResponse(makeResponse(503, { 'retry-after': '30' }), {})
          .retryAfterSeconds,
      ).toBeNull();
    });
  });
});

describe('predicados de ApiError', () => {
  const of = (statusCode: number) =>
    new ApiError({ statusCode, error: 'x', message: 'x' });

  it.each([400, 401, 403, 404, 409, 429, 499])('%d es error de cliente', s => {
    expect(of(s).isClientError).toBe(true);
  });

  it.each([500, 502, 503, 0])('%d NO es error de cliente', s => {
    expect(of(s).isClientError).toBe(false);
  });

  it('reconoce 401, 429 y el error de red', () => {
    expect(of(401).isUnauthorized).toBe(true);
    expect(of(429).isRateLimited).toBe(true);
    expect(of(0).isNetworkError).toBe(true);
    expect(of(500).isNetworkError).toBe(false);
  });

  it('apiNetworkError produce un error con status 0', () => {
    const error = apiNetworkError('sin conexión');
    expect(error.statusCode).toBe(0);
    expect(error.isNetworkError).toBe(true);
    expect(error.error).toBe('Network Error');
    expect(error.requestId).toBeNull();
  });

  it('isApiError distingue un ApiError de un Error corriente', () => {
    expect(isApiError(of(500))).toBe(true);
    expect(isApiError(new Error('x'))).toBe(false);
    expect(isApiError({ statusCode: 500 })).toBe(false);
    expect(isApiError(null)).toBe(false);
  });
});

describe('isAbortError', () => {
  it('reconoce el DOMException AbortError de fetch', () => {
    expect(isAbortError(new DOMException('abortado', 'AbortError'))).toBe(true);
  });

  it('reconoce un Error cuyo name es AbortError (polyfills, Node)', () => {
    const error = new Error('abortado');
    error.name = 'AbortError';
    expect(isAbortError(error)).toBe(true);
  });

  it('reconoce el motivo real de un AbortController abortado', () => {
    const controller = new AbortController();
    controller.abort();
    expect(isAbortError(controller.signal.reason)).toBe(true);
  });

  it.each([
    new Error('cualquier otro'),
    new DOMException('otro', 'TimeoutError'),
    'AbortError',
    null,
    undefined,
    { name: 'AbortError' },
  ])('no confunde %p con una cancelación', value => {
    expect(isAbortError(value)).toBe(false);
  });
});

describe('shouldRetryRequest — política compartida con React Query', () => {
  const apiError = (statusCode: number) =>
    new ApiError({ statusCode, error: 'x', message: 'x' });

  it.each([400, 401, 403, 404, 409, 422, 429])(
    'NO reintenta un %d (es determinista y gasta cuota de rate limit)',
    status => {
      expect(shouldRetryRequest(0, apiError(status))).toBe(false);
    },
  );

  it.each([500, 502, 503])('SÍ reintenta un %d', status => {
    expect(shouldRetryRequest(0, apiError(status))).toBe(true);
  });

  it('SÍ reintenta un error de red', () => {
    expect(shouldRetryRequest(0, apiNetworkError('offline'))).toBe(true);
  });

  it('NUNCA reintenta una cancelación', () => {
    expect(shouldRetryRequest(0, new DOMException('x', 'AbortError'))).toBe(false);
  });

  it('se rinde tras 2 intentos fallidos', () => {
    expect(shouldRetryRequest(0, apiError(500))).toBe(true);
    expect(shouldRetryRequest(1, apiError(500))).toBe(true);
    expect(shouldRetryRequest(2, apiError(500))).toBe(false);
    expect(shouldRetryRequest(3, apiError(500))).toBe(false);
  });

  it('un error desconocido se reintenta (puede ser transitorio)', () => {
    expect(shouldRetryRequest(0, new Error('boom'))).toBe(true);
    expect(shouldRetryRequest(0, 'string suelto')).toBe(true);
  });
});

describe('helpers de presentación', () => {
  it('getErrorMessage extrae el mensaje de cualquier valor lanzado', () => {
    expect(
      getErrorMessage(new ApiError({ statusCode: 409, error: 'x', message: 'dup' })),
    ).toBe('dup');
    expect(getErrorMessage(new Error('boom'))).toBe('boom');
    expect(getErrorMessage('texto')).toBe('texto');
    expect(getErrorMessage(null)).toBe('Ha ocurrido un error inesperado.');
    expect(getErrorMessage(null, 'fallback propio')).toBe('fallback propio');
  });

  it('getErrorRequestId solo devuelve id para ApiError', () => {
    expect(
      getErrorRequestId(
        new ApiError({
          statusCode: 500,
          error: 'x',
          message: 'x',
          requestId: 'req_1',
        }),
      ),
    ).toBe('req_1');
    expect(getErrorRequestId(new Error('x'))).toBeNull();
  });

  it('describeApiError añade el requestId para correlacionar con los logs', () => {
    const error = new ApiError({
      statusCode: 500,
      error: 'x',
      message: 'Fallo',
      requestId: 'req_9',
    });
    expect(describeApiError(error)).toBe('Fallo (ref. req_9)');
  });

  it('describeApiError informa del tiempo de espera en un 429', () => {
    const error = new ApiError({
      statusCode: 429,
      error: 'Too Many Requests',
      message: 'Demasiadas peticiones.',
      requestId: 'req_9',
      retryAfterSeconds: 30,
    });
    expect(describeApiError(error)).toContain('30 s');
    expect(describeApiError(error)).toContain('req_9');
  });

  it('describeApiError sin requestId devuelve solo el mensaje', () => {
    expect(describeApiError(new Error('Fallo'))).toBe('Fallo');
  });
});

describe('apiErrorFromResponse — 500 sin cuerpo JSON', () => {
  it('explica el fallo en vez de mostrar «Error 500»', () => {
    const error = apiErrorFromResponse(makeResponse(500), null);
    expect(error.message).not.toBe('Error 500');
    expect(error.message).toMatch(/servidor/);
  });
});
