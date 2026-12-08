/**
 * API de estadísticas del panel ROOT.
 */
import { httpClient, type HttpRequestOptions } from '@/common/api/HttpClient';
import type { RootDashboardResponse, RootStatsResponse } from '../types/root.types';

export async function getDashboard(
  options?: HttpRequestOptions,
): Promise<RootDashboardResponse> {
  return httpClient.get<RootDashboardResponse>('/root/dashboard', options);
}

export async function getStats(options?: HttpRequestOptions): Promise<RootStatsResponse> {
  return httpClient.get<RootStatsResponse>('/root/stats', options);
}
