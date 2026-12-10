import type {
  ApplyShortcutsResult,
  BackupSummary,
  CloudSyncStatus,
  DoctorReport,
  KitConfig,
  ResetResult,
  ShortcutType,
  ShortcutsStatus,
  StackAction,
  StackStatus,
  UninstallResult,
} from './kitTypes';

export class KitApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
    this.name = 'KitApiError';
  }
}

export const isKitApiError = (error: unknown): error is KitApiError =>
  error instanceof KitApiError;

interface RequestOptions {
  readonly method?: 'GET' | 'POST' | 'PATCH' | 'DELETE';
  readonly body?: unknown;
}

const safeJson = (text: string): unknown => {
  try {
    return JSON.parse(text);
  } catch {
    return {};
  }
};

/**
 * Cliente HTTP hacia `/api/kit/*` (mismo origen). El gateway local en el host
 * inyecta `X-Kit-Token` server-side; el navegador nunca conoce el token.
 */
async function kitRequest<T>(
  path: string,
  options: RequestOptions = {},
): Promise<T> {
  const response = await fetch(`/api/kit${path}`, {
    method: options.method ?? 'GET',
    headers:
      options.body !== undefined
        ? { 'Content-Type': 'application/json' }
        : undefined,
    body:
      options.body !== undefined ? JSON.stringify(options.body) : undefined,
    cache: 'no-store',
  });

  const text = await response.text();
  const payload = text ? (safeJson(text) as Record<string, unknown>) : {};

  if (!response.ok) {
    const message =
      typeof payload?.error === 'string'
        ? payload.error
        : `La API del motor local respondió ${response.status}.`;
    throw new KitApiError(message, response.status);
  }
  return payload as T;
}

export const kitApi = {
  doctor: (): Promise<DoctorReport> => kitRequest<DoctorReport>('/doctor'),
  status: (): Promise<StackStatus> => kitRequest<StackStatus>('/status'),
  config: (): Promise<KitConfig> => kitRequest<KitConfig>('/config'),
  cloudStatus: (): Promise<CloudSyncStatus> =>
    kitRequest<CloudSyncStatus>('/cloud/status'),
  verifyCloudSession: (): Promise<{ active: boolean; reason?: string }> =>
    kitRequest('/cloud/verify-session', { method: 'POST' }),
  startCloudPairing: (payload: {
    cloudApiUrl?: string;
    deviceName?: string;
  }): Promise<{
    code: string;
    expiresAt: string;
    cloudApiUrl: string;
    connectWebUrl: string;
  }> => kitRequest('/cloud/pair/start', { method: 'POST', body: payload }),
  exchangeCloudPairing: (payload: {
    cloudApiUrl?: string;
    code: string;
  }): Promise<{ status: 'pending' | 'approved'; deviceId?: string }> =>
    kitRequest('/cloud/pair/exchange', { method: 'POST', body: payload }),
  unlinkCloud: (): Promise<{ ok: true }> =>
    kitRequest('/cloud/unlink', { method: 'POST' }),
  syncCloudCapabilities: (): Promise<{ ok: true; tier: string }> =>
    kitRequest('/cloud/sync-capabilities', { method: 'POST' }),
  updateConfig: (patch: {
    uiPort?: number;
    bindHost?: string;
    activeProfiles?: string[];
    localBuild?: boolean;
  }): Promise<KitConfig> =>
    kitRequest<KitConfig>('/config', { method: 'PATCH', body: patch }),

  startStack: (): Promise<StackAction> =>
    kitRequest<StackAction>('/stack/start', { method: 'POST' }),
  stopStack: (): Promise<StackAction> =>
    kitRequest<StackAction>('/stack/stop', { method: 'POST' }),
  restartStack: (): Promise<StackAction> =>
    kitRequest<StackAction>('/stack/restart', { method: 'POST' }),
  updateImages: (): Promise<StackAction> =>
    kitRequest<StackAction>('/stack/update', { method: 'POST' }),

  backups: (): Promise<{ backups: readonly BackupSummary[] }> =>
    kitRequest<{ backups: readonly BackupSummary[] }>('/backups'),
  createBackup: (includeRenders: boolean): Promise<BackupSummary> =>
    kitRequest<BackupSummary>('/backups', {
      method: 'POST',
      body: { includeRenders },
    }),
  restoreBackup: (id: string): Promise<{ restoredId: string }> =>
    kitRequest<{ restoredId: string }>(
      `/backups/${encodeURIComponent(id)}/restore`,
      { method: 'POST', body: { confirm: true } },
    ),

  resetData: (keepRootUser: boolean): Promise<ResetResult> =>
    kitRequest<ResetResult>('/reset-data', {
      method: 'POST',
      body: { confirmPhrase: 'BORRAR DATOS', keepRootUser },
    }),
  uninstall: (
    purgeData: boolean,
    purgeImages: boolean,
  ): Promise<UninstallResult> =>
    kitRequest<UninstallResult>('/uninstall', {
      method: 'POST',
      body: { confirmPhrase: 'DESINSTALAR', purgeData, purgeImages },
    }),

  shortcutsStatus: (): Promise<ShortcutsStatus> =>
    kitRequest<ShortcutsStatus>('/shortcuts'),
  updateShortcuts: (
    types: readonly ShortcutType[],
  ): Promise<ApplyShortcutsResult> =>
    kitRequest<ApplyShortcutsResult>('/shortcuts', {
      method: 'POST',
      body: { types },
    }),
};

export const motorLocalKeys = {
  doctor: ['motor-local', 'doctor'] as const,
  status: ['motor-local', 'status'] as const,
  config: ['motor-local', 'config'] as const,
  cloudStatus: ['motor-local', 'cloud-status'] as const,
  backups: ['motor-local', 'backups'] as const,
  shortcuts: ['motor-local', 'shortcuts'] as const,
};
