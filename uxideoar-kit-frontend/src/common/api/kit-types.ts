/** Tipos espejo de los DTOs de la API local del Kit (solo lo que la UI usa). */

export type CheckStatus = 'ok' | 'warning' | 'error' | 'off';

export interface DoctorCheck {
  readonly id: string;
  readonly label: string;
  readonly status: CheckStatus;
  readonly required: boolean;
  readonly detail: string;
  readonly remediation?: string;
}

export interface DoctorReport {
  readonly ready: boolean;
  readonly checks: readonly DoctorCheck[];
  readonly checkedAt: string;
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
