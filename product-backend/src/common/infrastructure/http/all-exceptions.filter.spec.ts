import { ArgumentsHost, ConflictException } from '@nestjs/common';
import { AllExceptionsFilter } from './all-exceptions.filter';
import type { ApiErrorResponse } from './exception-mapping';
import { REQUEST_ID_HEADER, runWithRequestContext } from './request-context';

function makeHost(overrides: Record<string, unknown> = {}) {
  const json = jest.fn();
  const status = jest.fn(() => ({ json }));
  const setHeader = jest.fn();
  const response = { status, setHeader, headersSent: false };
  const request = {
    url: '/users/42',
    method: 'PATCH',
    ip: '10.0.0.1',
    get: jest.fn(() => 'jest-agent'),
    ...overrides,
  };

  const host = {
    switchToHttp: () => ({
      getResponse: () => response,
      getRequest: () => request,
    }),
  } as unknown as ArgumentsHost;

  return { host, response, json, status, setHeader };
}

function bodyOf(json: jest.Mock): ApiErrorResponse {
  const calls = json.mock.calls as unknown[][];
  return calls.at(-1)?.[0] as ApiErrorResponse;
}

describe('AllExceptionsFilter', () => {
  beforeAll(() => {
    // Silencia el logger de Nest: el filtro registra a propósito y no se está
    // probando el canal de log, sino la respuesta HTTP.
    jest.spyOn(console, 'log').mockImplementation(() => {});
  });
  afterAll(() => jest.restoreAllMocks());

  it('emite el shape de error unificado y completo', () => {
    const { host, json, status } = makeHost();
    new AllExceptionsFilter().catch(new ConflictException('duplicado'), host);

    expect(status).toHaveBeenCalledWith(409);
    const expected: {
      statusCode: number;
      error: string;
      message: string;
      requestId: unknown;
      timestamp: unknown;
      path: string;
      method: string;
      details: unknown;
    } = {
      statusCode: 409,
      error: 'Conflict',
      message: 'duplicado',
      requestId: expect.any(String),
      timestamp: expect.stringMatching(
        /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/,
      ),
      path: '/users/42',
      method: 'PATCH',
      details: 'duplicado',
    };
    expect(bodyOf(json)).toEqual(expected);
  });

  it('reutiliza el requestId del contexto de la petición', () => {
    const { host, json, setHeader } = makeHost();
    runWithRequestContext(
      { requestId: 'req_fijo', startedAt: Date.now() },
      () => new AllExceptionsFilter().catch(new Error('boom'), host),
    );

    expect(bodyOf(json).requestId).toBe('req_fijo');
    expect(setHeader).toHaveBeenCalledWith(REQUEST_ID_HEADER, 'req_fijo');
  });

  it('cae al requestId de la request si no hay contexto activo', () => {
    const { host, json } = makeHost({ requestId: 'req_de_la_request' });
    new AllExceptionsFilter().catch(new Error('boom'), host);
    expect(bodyOf(json).requestId).toBe('req_de_la_request');
  });

  it('genera un requestId nuevo si el error precede al middleware', () => {
    const { host, json } = makeHost();
    new AllExceptionsFilter().catch(new Error('boom'), host);
    expect(bodyOf(json).requestId).toMatch(/^req_/);
  });

  it('el mismo id va en el cuerpo y en la cabecera x-request-id', () => {
    const { host, json, setHeader } = makeHost();
    new AllExceptionsFilter().catch(new Error('boom'), host);
    expect(setHeader).toHaveBeenCalledWith(
      REQUEST_ID_HEADER,
      bodyOf(json).requestId,
    );
  });

  it('no intenta fijar la cabecera si la respuesta ya empezó a enviarse', () => {
    const { host, response, setHeader } = makeHost();
    response.headersSent = true;
    new AllExceptionsFilter().catch(new Error('boom'), host);
    expect(setHeader).not.toHaveBeenCalled();
  });

  it('un error desconocido no filtra el mensaje interno en producción', () => {
    const previous = process.env.NODE_ENV;
    process.env.NODE_ENV = 'production';
    try {
      const { host, json, status } = makeHost();
      new AllExceptionsFilter().catch(
        new Error('SELECT * FROM users -- credenciales de la BD'),
        host,
      );

      expect(status).toHaveBeenCalledWith(500);
      expect(JSON.stringify(bodyOf(json))).not.toContain('SELECT');
      expect(bodyOf(json).details).toBeNull();
    } finally {
      process.env.NODE_ENV = previous;
    }
  });

  it('normaliza `details` ausente a null (el contrato siempre trae la clave)', () => {
    const { host, json } = makeHost();
    new AllExceptionsFilter().catch('string suelto', host);
    expect(bodyOf(json)).toHaveProperty('details', null);
  });
});
