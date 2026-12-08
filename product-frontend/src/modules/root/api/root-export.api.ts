/**
 * API de exportación de usuarios (panel ROOT).
 *
 * CONTRATO NUEVO: `POST /root/users/export` acepta `?page=&limit=` y devuelve
 * `pagination: { page, limit, total, exported, truncated, nextPage, warning? }`.
 * Antes cortaba en 10.000 filas EN SILENCIO; ahora `truncated: true` indica que
 * quedan filas y hay que pedir `nextPage`.
 */
import { httpClient } from '@/common/api/HttpClient';

export interface RootExportParams {
  format?: 'json' | 'csv';
  role?: string;
  includeDeleted?: boolean;
  page?: number;
  limit?: number;
}

export interface RootExportPagination {
  page: number;
  limit: number;
  total: number;
  exported: number;
  /** `true` si quedan filas sin exportar: hay que pedir `nextPage`. */
  truncated: boolean;
  nextPage: number | null;
  warning?: string;
}

export interface RootExportJsonResponse {
  format: 'json';
  users: unknown[];
  pagination: RootExportPagination;
}

export interface RootExportCsvResponse {
  format: 'csv';
  content: string;
  pagination: RootExportPagination;
}

export type RootExportResponse = RootExportJsonResponse | RootExportCsvResponse;

/** Exporta UNA página. Revisa siempre `pagination.truncated` en la respuesta. */
export async function exportUsers(
  params: RootExportParams = {},
): Promise<RootExportResponse> {
  const searchParams = new URLSearchParams();
  if (params.format) searchParams.append('format', params.format);
  if (params.role) searchParams.append('role', params.role);
  if (params.includeDeleted) searchParams.append('includeDeleted', 'true');
  if (params.page != null) searchParams.append('page', String(params.page));
  if (params.limit != null) searchParams.append('limit', String(params.limit));
  const query = searchParams.toString();
  return httpClient.post<RootExportResponse>(
    `/root/users/export${query ? `?${query}` : ''}`,
    {},
  );
}

/** Tope de páginas por exportación, para no colgar el navegador ante un bug. */
const MAX_EXPORT_PAGES = 100;

/**
 * Exporta TODAS las páginas siguiendo `pagination.nextPage` hasta que
 * `truncated` sea `false`. Es la forma correcta de exportar: llamar una sola
 * vez a `exportUsers` perdía en silencio todo lo que pasara del límite.
 */
export async function exportAllUsers(
  params: Omit<RootExportParams, 'page'> = {},
): Promise<{
  format: 'json' | 'csv';
  /** Filas en JSON, o los CSV de cada página (el primero conserva la cabecera). */
  users: unknown[];
  csvChunks: string[];
  total: number;
  exported: number;
  /** `true` si se alcanzó `MAX_EXPORT_PAGES` antes de terminar. */
  incomplete: boolean;
}> {
  const users: unknown[] = [];
  const csvChunks: string[] = [];
  let page = 1;
  let pages = 0;
  let total = 0;
  let exported = 0;
  let format: 'json' | 'csv' = params.format ?? 'json';

  for (;;) {
    const res = await exportUsers({ ...params, page });
    format = res.format;

    if (res.format === 'json') users.push(...res.users);
    else csvChunks.push(res.content);

    total = res.pagination.total;
    exported += res.pagination.exported;
    pages += 1;

    if (!res.pagination.truncated || res.pagination.nextPage == null) {
      return { format, users, csvChunks, total, exported, incomplete: false };
    }
    if (pages >= MAX_EXPORT_PAGES) {
      return { format, users, csvChunks, total, exported, incomplete: true };
    }
    page = res.pagination.nextPage;
  }
}
