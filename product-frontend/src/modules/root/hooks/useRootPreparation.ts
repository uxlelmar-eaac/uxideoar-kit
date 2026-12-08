'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef } from 'react';
import { describeApiError } from '@/common/api/ApiError';
import { httpClient, type HttpRequestOptions } from '@/common/api/HttpClient';
import { createQueryKeys } from '@/common/api/query-keys';

export type PreparationGroup =
  'runtime' | 'system' | 'database' | 'config' | 'storage' | 'sidecars';
export type PreparationNeed = 'required' | 'recommended' | 'optional';
export type PreparationStatus = 'ok' | 'missing' | 'warning' | 'off';
export type InstallBlockedReason =
  | 'no-package-manager'
  | 'needs-sudo'
  | 'needs-docker'
  | 'needs-env-file'
  | 'needs-nvidia'
  | 'needs-python'
  | 'needs-database'
  | 'manual-only';

/** What the server can do for one check: a button, a switch, or a command to copy. */
export interface PreparationAction {
  installable: boolean;
  blockedReason?: InstallBlockedReason;
  manualCommand?: string;
  switchable: boolean;
  isEnabled: boolean;
}

export interface PreparationCheck {
  id: string;
  group: PreparationGroup;
  need: PreparationNeed;
  status: PreparationStatus;
  detail?: string;
  /** Absent on a backend older than the install buttons. */
  action?: PreparationAction;
}

export interface PreparationPlatform {
  os: string;
  label: string;
  packageManager: string | null;
  canElevate: boolean;
  composeEngine: 'docker' | 'podman' | null;
  composeEnvFile: string | null;
  hasNvidiaGpu: boolean;
}

/** `GET /root/preparation`: presence only, never a configured value. */
export interface PreparationReport {
  environment: string;
  checkedAt: string;
  summary: Record<PreparationStatus, number>;
  checks: PreparationCheck[];
  platform?: PreparationPlatform;
}

export interface PreparationInstallJob {
  id: string;
  checkId: string;
  status: 'running' | 'done' | 'failed';
  startedAt: string;
  finishedAt?: string;
  log: string;
}

export const PREPARATION_GROUP_ORDER: readonly PreparationGroup[] = [
  'runtime',
  'system',
  'database',
  'config',
  'storage',
  'sidecars',
];

const keys = createQueryKeys('root-preparation', ['report', 'job']);
const INSTALL_POLL_MS = 1500;

export function getPreparation(options?: HttpRequestOptions): Promise<PreparationReport> {
  return httpClient.get<PreparationReport>('/root/preparation', options);
}

const getInstallJob = (options?: HttpRequestOptions) =>
  httpClient.get<{ job: PreparationInstallJob | null }>('/root/preparation/install', options);

const encodeCheck = (checkId: string) => encodeURIComponent(checkId);

export function useRootPreparation() {
  const query = useQuery({
    queryKey: keys.report.all,
    queryFn: ({ signal }) => getPreparation({ signal }),
    staleTime: 30_000,
    refetchOnWindowFocus: false,
  });
  return {
    report: query.data ?? null,
    loading: query.isPending,
    refreshing: query.isFetching,
    error: query.isError,
    refetch: () => void query.refetch(),
  };
}

/** Install buttons and engine switches; polls the job while it runs. */
export function usePreparationActions() {
  const queryClient = useQueryClient();
  const refreshReport = () => void queryClient.invalidateQueries({ queryKey: keys.report.all });

  const job = useQuery({
    queryKey: keys.job.all,
    queryFn: ({ signal }) => getInstallJob({ signal }),
    refetchInterval: current =>
      current.state.data?.job?.status === 'running' ? INSTALL_POLL_MS : false,
    refetchOnWindowFocus: false,
  });
  const currentJob = job.data?.job ?? null;

  // A finished install changes what the server has: check it again once.
  const previousStatus = useRef(currentJob?.status);
  useEffect(() => {
    const wasRunning = previousStatus.current === 'running';
    previousStatus.current = currentJob?.status;
    if (wasRunning && currentJob?.status !== 'running') refreshReport();
  });

  const install = useMutation({
    mutationFn: (checkId: string) =>
      httpClient.post<{ job: PreparationInstallJob }>(
        `/root/preparation/install/${encodeCheck(checkId)}`,
      ),
    onSuccess: data => queryClient.setQueryData(keys.job.all, data),
  });

  const toggle = useMutation({
    mutationFn: ({ checkId, enabled }: { checkId: string; enabled: boolean }) =>
      httpClient.put<{ checkId: string; isEnabled: boolean }>(
        `/root/preparation/switches/${encodeCheck(checkId)}`,
        { enabled },
      ),
    onSettled: refreshReport,
  });

  return {
    job: currentJob,
    isInstalling: install.isPending || currentJob?.status === 'running',
    installError: install.error ? describeApiError(install.error, 'No se pudo instalar') : null,
    toggleError: toggle.error ? describeApiError(toggle.error, 'No se pudo cambiar') : null,
    install: (checkId: string) => install.mutate(checkId),
    setEnabled: (checkId: string, enabled: boolean) => toggle.mutate({ checkId, enabled }),
    pendingToggleId: toggle.isPending ? (toggle.variables?.checkId ?? null) : null,
    refreshReport,
  };
}
