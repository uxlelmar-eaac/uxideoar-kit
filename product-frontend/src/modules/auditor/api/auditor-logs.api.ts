import { httpClient, type HttpRequestOptions } from '@/common/api/HttpClient';
import { mapAuditorLogsResponse } from '../reception/map-auditor-logs.mapper';
import type { AuditorLogsListResponse, AuditorLogsQueryParams } from '../types/auditor.types';

function buildQuery(params: AuditorLogsQueryParams): string {
  const sp = new URLSearchParams();
  if (params.page != null) sp.append('page', String(params.page));
  if (params.limit != null) sp.append('limit', String(params.limit));
  if (params.level) sp.append('level', params.level);
  if (params.action) sp.append('action', params.action);
  if (params.actorUserId != null) sp.append('actorUserId', String(params.actorUserId));
  if (params.correlationId) sp.append('correlationId', params.correlationId);
  if (params.result) sp.append('result', params.result);
  if (params.from) sp.append('from', params.from);
  if (params.to) sp.append('to', params.to);
  const q = sp.toString();
  return q ? `/audit-logs?${q}` : '/audit-logs';
}

/** `GET /audit-logs` (ROOT, AUDITOR o LOG_MANAGER). */
export async function getAuditorLogs(
  params: AuditorLogsQueryParams = {},
  options?: HttpRequestOptions,
): Promise<AuditorLogsListResponse> {
  const raw = await httpClient.get<unknown>(buildQuery(params), options);
  return mapAuditorLogsResponse(raw);
}

/** `POST /audit-logs/purge` (solo ROOT; operación destructiva y auditada). */
export async function purgeAuditorLogsBefore(beforeIso: string): Promise<{ deleted: number }> {
  return httpClient.post<{ deleted: number }>('/audit-logs/purge', { before: beforeIso });
}
