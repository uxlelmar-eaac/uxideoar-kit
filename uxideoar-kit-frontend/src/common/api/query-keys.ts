import { httpClient } from './HttpClient';
import type {
  BackupSummary,
  CloudSyncStatus,
  DoctorReport,
  KitConfig,
  ResetResult,
  StackAction,
  StackStatus,
  UninstallResult,
} from './kit-types';

/** Funciones tipadas contra la API local del Kit (vía BFF /api/kit/*). */

export const kitApi = {
  doctor: (): Promise<DoctorReport> => httpClient.get<DoctorReport>('/doctor'),
  status: (): Promise<StackStatus> => httpClient.get<StackStatus>('/status'),
  config: (): Promise<KitConfig> => httpClient.get<KitConfig>('/config'),
  cloudStatus: (): Promise<CloudSyncStatus> =>
    httpClient.get<CloudSyncStatus>('/cloud/status'),
  verifyCloudSession: (): Promise<{ active: boolean; reason?: string }> =>
    httpClient.post('/cloud/verify-session'),
  startCloudPairing: (payload: {
    cloudApiUrl?: string;
    deviceName?: string;
  }): Promise<{
    code: string;
    expiresAt: string;
    cloudApiUrl: string;
    connectWebUrl: string;
  }> => httpClient.post('/cloud/pair/start', payload),
  exchangeCloudPairing: (payload: {
    cloudApiUrl?: string;
    code: string;
  }): Promise<{ status: 'pending' | 'approved'; deviceId?: string }> =>
    httpClient.post('/cloud/pair/exchange', payload),
  unlinkCloud: (): Promise<{ ok: true }> => httpClient.post('/cloud/unlink'),
  syncCloudCapabilities: (): Promise<{ ok: true; tier: string }> =>
    httpClient.post('/cloud/sync-capabilities'),
  updateConfig: (patch: {
    uiPort?: number;
    bindHost?: string;
    activeProfiles?: string[];
    localBuild?: boolean;
  }): Promise<KitConfig> => httpClient.patch<KitConfig>('/config', patch),

  startStack: (): Promise<StackAction> =>
    httpClient.post<StackAction>('/stack/start'),
  stopStack: (): Promise<StackAction> =>
    httpClient.post<StackAction>('/stack/stop'),
  restartStack: (): Promise<StackAction> =>
    httpClient.post<StackAction>('/stack/restart'),
  updateImages: (): Promise<StackAction> =>
    httpClient.post<StackAction>('/stack/update'),

  backups: (): Promise<{ backups: readonly BackupSummary[] }> =>
    httpClient.get<{ backups: readonly BackupSummary[] }>('/backups'),
  createBackup: (includeRenders: boolean): Promise<BackupSummary> =>
    httpClient.post<BackupSummary>('/backups', { includeRenders }),
  restoreBackup: (id: string): Promise<{ restoredId: string }> =>
    httpClient.post<{ restoredId: string }>(
      `/backups/${encodeURIComponent(id)}/restore`,
      {
        confirm: true,
      },
    ),

  resetData: (keepRootUser: boolean): Promise<ResetResult> =>
    httpClient.post<ResetResult>('/reset-data', {
      confirmPhrase: 'BORRAR DATOS',
      keepRootUser,
    }),
  uninstall: (
    purgeData: boolean,
    purgeImages: boolean,
  ): Promise<UninstallResult> =>
    httpClient.post<UninstallResult>('/uninstall', {
      confirmPhrase: 'DESINSTALAR',
      purgeData,
      purgeImages,
    }),
};

export const queryKeys = {
  doctor: ['doctor'] as const,
  status: ['status'] as const,
  config: ['config'] as const,
  backups: ['backups'] as const,
};
