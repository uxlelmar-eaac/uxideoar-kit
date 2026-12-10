/** Tipos espejo de los DTOs de la API local del Kit (/api/kit/*). */

export type CheckStatus = 'ok' | 'warning' | 'error' | 'off';

export interface DoctorCheck {
  readonly id: string;
  readonly label: string;
  readonly status: CheckStatus;
  readonly required: boolean;
  readonly detail: string;
  readonly remediation?: string;
}

export type HardwareTier = 'basic' | 'standard' | 'pro' | 'gpu';

export interface HardwareProfile {
  readonly tier: HardwareTier;
  readonly cpuCores: number;
  readonly ramGb: number;
  readonly diskFreeGb: number;
  readonly gpuVendor: 'nvidia' | 'apple' | 'none';
  readonly recommendedProfiles: readonly string[];
  readonly ffmpegPreset: 'veryfast' | 'fast' | 'medium';
  readonly ffmpegEncoder: 'libx264' | 'h264_nvenc' | 'h264_videotoolbox';
  readonly concurrency: 1 | 2;
  readonly summary: string;
}

export interface DoctorReport {
  readonly ready: boolean;
  readonly checks: readonly DoctorCheck[];
  readonly hardware?: HardwareProfile;
  readonly checkedAt: string;
}

export interface CloudSyncStatus {
  readonly linked: boolean;
  readonly cloudApiUrl: string;
  readonly cloudWebUrl: string;
  readonly deviceId: string | null;
  readonly userEmail: string | null;
  readonly sessionActive: boolean;
  readonly blockReason: string | null;
  readonly connected: boolean;
  readonly activeJobId: string | null;
  readonly lastSyncAt: string | null;
  readonly outputDir: string;
  readonly kitMode: 'cloud-agent' | 'standalone';
  readonly updateAvailable: boolean;
  readonly latestKitVersion: string | null;
  readonly minKitVersion: string | null;
  readonly releaseUrl: string | null;
  readonly donationUrl: string | null;
  readonly lastError: string | null;
}

export interface ContainerSummary {
  readonly name: string;
  readonly state: string;
  readonly health?: string;
}

export interface BackendHealth {
  readonly database?: boolean;
  readonly render?: {
    readonly ffmpeg?: boolean;
    readonly ffprobe?: boolean;
    readonly edgeTts?: boolean;
  };
  readonly sidecars?: Record<string, { readonly state: string }>;
}

export interface StackStatus {
  readonly running: boolean;
  readonly uiUrl: string;
  readonly containers: readonly ContainerSummary[];
  readonly backendHealth?: BackendHealth | null;
  readonly activeProfiles: readonly string[];
  readonly version: string;
}

export interface StackAction {
  readonly uiUrl?: string;
  readonly timestamp: string;
  readonly initialRootCredentials?: {
    readonly email: string;
    readonly password: string;
  };
  readonly pulledImages?: readonly string[];
}

export interface KitConfig {
  readonly kitHome: string;
  readonly uiPort: number;
  readonly bindHost: string;
  readonly activeProfiles: readonly string[];
  readonly localBuild: boolean;
  readonly initialized: boolean;
  readonly version: string;
}

export interface BackupSummary {
  readonly id: string;
  readonly createdAt: string;
  readonly sizeBytes: number;
  readonly hasChecksums: boolean;
  readonly includeRenders: boolean;
}

export interface ResetResult {
  readonly resetAt: string;
  readonly keptRootUser: boolean;
}

export interface UninstallResult {
  readonly uninstalledAt: string;
  readonly purgedData: boolean;
  readonly purgedImages: boolean;
}

export type ShortcutType = 'menu' | 'desktop' | 'taskbar';

export interface ShortcutOption {
  readonly type: ShortcutType;
  readonly label: string;
  readonly supported: boolean;
  readonly installed: boolean;
  readonly path?: string;
  readonly note?: string;
}

export interface ShortcutsStatus {
  readonly platform: 'linux' | 'darwin' | 'win32';
  readonly launcherPath: string | null;
  readonly iconPath: string | null;
  readonly options: readonly ShortcutOption[];
}

export interface ApplyShortcutsResult {
  readonly status: ShortcutsStatus;
  readonly warnings: readonly string[];
}
