import { Injectable } from '@nestjs/common';
import { sidecarEndpointFromEnv } from '../../../common/infrastructure/sidecar/sidecar-job.client';
import { VIDEO_PROVIDER_IDS, type VideoProviderId } from '../domain/video-generation';
import { AiConnectionRepository } from '../infrastructure/ai-connection.repository';
import { SecretCipher } from '../infrastructure/secret-cipher';

export interface VideoCredentialsOf {
  readonly providerId: VideoProviderId;
  readonly apiKey: string;
  readonly baseUrl: string;
}

/**
 * The GPU worker spends the deployment's money, not the user's key, so each
 * user gets a daily allowance of clips from it (UTC day). 0 means no limit.
 */
const DEFAULT_GPU_DAILY_CLIPS_PER_USER = 30;

export const gpuDailyClipsPerUser = (raw: string | undefined = process.env.GPU_DAILY_CLIPS_PER_USER): number => {
  if (raw === undefined || raw.trim() === '') return DEFAULT_GPU_DAILY_CLIPS_PER_USER;
  const value = Number(raw);
  return Number.isInteger(value) && value >= 0 ? value : DEFAULT_GPU_DAILY_CLIPS_PER_USER;
};

const startOfUtcDay = (now: Date): Date => new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));

/** Providers that bill the user's own key; `open-gpu` is the deployment's worker. */
const USER_KEY_PROVIDERS = VIDEO_PROVIDER_IDS.filter((id) => id !== 'open-gpu');

/** The deployment's GPU worker as a clip provider; null when `GPU_WORKER_URL` is not set. */
export const openGpuCredentials = (): VideoCredentialsOf | null => {
  const endpoint = sidecarEndpointFromEnv('GPU_WORKER_URL', 'GPU_WORKER_TOKEN');
  return endpoint === null ? null : { providerId: 'open-gpu', apiKey: endpoint.token, baseUrl: endpoint.baseUrl };
};

/**
 * The user's own clip keys, then the deployment's GPU worker when there is
 * one. A text-only provider is ignored; there is no deployment cloud key.
 */
@Injectable()
export class AiVideoCredentials {
  constructor(
    private readonly repository: AiConnectionRepository,
    private readonly cipher: SecretCipher,
  ) {}

  /** Clip providers available, in preference order (Grok, Gemini, then the GPU worker). */
  async providers(userId: number): Promise<VideoProviderId[]> {
    const rows = await this.usableRows(userId);
    const own = USER_KEY_PROVIDERS.filter((providerId) => rows.some((row) => row.providerId === providerId));
    return openGpuCredentials() !== null && (await this.hasGpuAllowance(userId)) ? [...own, 'open-gpu'] : own;
  }

  /** The preferred provider when usable, else the first usable one. */
  async credentialsFor(userId: number, preferred: VideoProviderId | null = null): Promise<VideoCredentialsOf | null> {
    const order: VideoProviderId[] = preferred
      ? [preferred, ...VIDEO_PROVIDER_IDS.filter((id) => id !== preferred)]
      : [...VIDEO_PROVIDER_IDS];
    const rows = await this.usableRows(userId);
    for (const providerId of order) {
      if (providerId === 'open-gpu') {
        const gpu = openGpuCredentials();
        if (gpu && (await this.hasGpuAllowance(userId))) return gpu;
        continue;
      }
      const row = rows.find((candidate) => candidate.providerId === providerId);
      if (row?.secretCipher) {
        return { providerId, apiKey: this.cipher.decrypt(row.secretCipher), baseUrl: row.baseUrl };
      }
    }
    return null;
  }

  private async hasGpuAllowance(userId: number): Promise<boolean> {
    const allowance = gpuDailyClipsPerUser();
    if (allowance === 0) return true;
    const used = await this.repository.countClipsSince(userId, 'open-gpu', startOfUtcDay(new Date()));
    return used < allowance;
  }

  private async usableRows(userId: number) {
    return (await this.repository.listForUser(userId)).filter(
      (row) => row.secretCipher !== null && row.status !== 'INVALID',
    );
  }
}
