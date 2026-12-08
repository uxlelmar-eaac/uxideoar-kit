'use client';

import { useQuery } from '@tanstack/react-query';
import { getStats } from '../api/root-stats.api';
import { rootQueryKeys } from '../model/root.query-keys';
import type { RootStatsResponse } from '../types/root.types';

interface UseRootStatsResult {
  stats: RootStatsResponse | null;
  loading: boolean;
  error: boolean;
  refetch: () => Promise<unknown>;
}

/** `GET /root/stats`. */
export function useRootStats(): UseRootStatsResult {
  const query = useQuery({
    queryKey: rootQueryKeys.stats(),
    queryFn: ({ signal }) => getStats({ signal }),
    refetchOnWindowFocus: true,
    staleTime: 15_000,
  });

  return {
    stats: query.data ?? null,
    loading: query.isPending,
    error: query.isError,
    refetch: () => query.refetch(),
  };
}
