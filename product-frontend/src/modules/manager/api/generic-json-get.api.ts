import { httpClient, type HttpRequestOptions } from '@/common/api/HttpClient';

/**
 * GET genérico para tablas u otros consumidores que construyen la URL completa.
 * Acepta `signal` para que React Query pueda cancelar la petición al desmontar.
 */
export async function getJson<T>(
  endpointWithQuery: string,
  options?: HttpRequestOptions,
): Promise<T> {
  return httpClient.get<T>(endpointWithQuery, options);
}
