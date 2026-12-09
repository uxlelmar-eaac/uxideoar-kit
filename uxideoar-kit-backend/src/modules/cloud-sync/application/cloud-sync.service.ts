import {
  BadRequestException,
  Injectable,
  Logger,
  OnModuleDestroy,
} from '@nestjs/common';
import { mkdir, writeFile } from 'node:fs/promises';
import { homedir, hostname } from 'node:os';
import { join } from 'node:path';
import {
  readKitConfig,
  readKitEnvRecord,
  writeKitConfig,
  writeKitEnvRecord,
} from '../../../common/config/kit-config.store';
import { kitHome } from '../../../common/config/kit-paths';
import { RunDoctorUseCase } from '../../doctor/application/run-doctor.use-case';
import { AssetCacheService } from '../domain/asset-cache.service';

export interface CloudSyncStatusDto {
  readonly linked: boolean;
  readonly cloudApiUrl: string;
  readonly deviceId: string | null;
  readonly connected: boolean;
  readonly activeJobId: string | null;
  readonly lastSyncAt: string | null;
  readonly outputDir: string;
  readonly kitMode: 'cloud-agent' | 'standalone';
  readonly lastError: string | null;
}

interface BundleAsset {
  readonly assetId: number;
  readonly storageKey: string;
  readonly mimeType: string;
  readonly byteSize: number;
  readonly sha256: string | null;
  readonly downloadUrl: string;
}

interface CloudRenderBundle {
  readonly jobId: string;
  readonly templateId: string;
  readonly scriptText: string;
  readonly assets: readonly BundleAsset[];
  readonly thumbnailUploadUrl: string | null;
}

const normalizeApiUrl = (raw: string): string => {
  const trimmed = raw.trim().replace(/\/+$/, '');
  if (!/^https?:\/\/.+/.test(trimmed)) {
    throw new BadRequestException(
      'La URL de la nube debe empezar con http:// o https://',
    );
  }
  return trimmed;
};

export const defaultVideoOutputDir = (): string =>
  join(homedir(), 'Videos', 'Uxideoar');

@Injectable()
export class CloudSyncService implements OnModuleDestroy {
  private readonly logger = new Logger(CloudSyncService.name);
  private sseAbort: AbortController | null = null;
  private connected = false;
  private activeJobId: string | null = null;
  private lastSyncAt: string | null = null;
  private lastError: string | null = null;

  constructor(private readonly doctor: RunDoctorUseCase) {}

  onModuleDestroy(): void {
    this.disconnectEventStream();
  }

  async getStatus(): Promise<CloudSyncStatusDto> {
    const [config, env] = await Promise.all([
      readKitConfig(),
      readKitEnvRecord(),
    ]);
    const token = (env?.CLOUD_DEVICE_TOKEN ?? '').trim();
    const cloudApiUrl =
      (env?.CLOUD_API_URL ?? config.cloudApiUrl ?? '').trim();
    const deviceId = (env?.CLOUD_DEVICE_ID ?? '').trim() || null;

    return {
      linked: Boolean(token && cloudApiUrl),
      cloudApiUrl,
      deviceId,
      connected: this.connected,
      activeJobId: this.activeJobId,
      lastSyncAt: this.lastSyncAt,
      outputDir: config.outputDir.trim() || defaultVideoOutputDir(),
      kitMode: config.kitMode,
      lastError: this.lastError,
    };
  }

  async startPairing(params: {
    cloudApiUrl: string;
    deviceName?: string;
  }): Promise<{ code: string; expiresAt: string; cloudApiUrl: string }> {
    const apiUrl = normalizeApiUrl(params.cloudApiUrl);
    const config = await readKitConfig();
    const res = await fetch(`${apiUrl}/kit/pairing/start`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        deviceName: (params.deviceName ?? hostname()).trim().slice(0, 80),
        platform: process.platform,
        arch: process.arch === 'x64' ? 'amd64' : process.arch,
        kitVersion: config.version,
      }),
    });
    if (!res.ok) {
      throw new BadRequestException(
        `No se pudo iniciar el emparejamiento (${res.status}).`,
      );
    }
    const body = (await res.json()) as { code: string; expiresAt: string };
    return { code: body.code, expiresAt: body.expiresAt, cloudApiUrl: apiUrl };
  }

  async exchangePairing(params: {
    cloudApiUrl: string;
    code: string;
  }): Promise<{
    status: 'pending' | 'approved';
    deviceId?: string;
  }> {
    const apiUrl = normalizeApiUrl(params.cloudApiUrl);
    const res = await fetch(`${apiUrl}/kit/pairing/exchange`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ code: params.code.trim().toUpperCase() }),
    });
    if (!res.ok) {
      throw new BadRequestException(
        `Código de emparejamiento inválido o expirado (${res.status}).`,
      );
    }
    const body = (await res.json()) as {
      status: 'pending' | 'approved';
      deviceId?: string;
      deviceToken?: string;
    };
    if (body.status !== 'approved' || !body.deviceToken || !body.deviceId) {
      return { status: 'pending' };
    }

    const [env, config] = await Promise.all([
      readKitEnvRecord(),
      readKitConfig(),
    ]);
    await writeKitEnvRecord({
      ...(env ?? {}),
      CLOUD_API_URL: apiUrl,
      CLOUD_DEVICE_ID: body.deviceId,
      CLOUD_DEVICE_TOKEN: body.deviceToken,
    });
    await writeKitConfig({
      ...config,
      cloudApiUrl: apiUrl,
      kitMode: 'cloud-agent',
    });

    await this.syncCapabilities().catch((err) => {
      this.logger.warn(
        `No se pudieron reportar capacidades tras vincular: ${err instanceof Error ? err.message : String(err)}`,
      );
    });
    void this.connectEventStream();

    return { status: 'approved', deviceId: body.deviceId };
  }

  async unlink(): Promise<{ ok: true }> {
    this.disconnectEventStream();
    const [env, config] = await Promise.all([
      readKitEnvRecord(),
      readKitConfig(),
    ]);
    if (env) {
      const next = { ...env };
      delete next.CLOUD_DEVICE_TOKEN;
      delete next.CLOUD_DEVICE_ID;
      await writeKitEnvRecord(next);
    }
    await writeKitConfig({ ...config, cloudApiUrl: '' });
    this.lastError = null;
    return { ok: true };
  }

  async syncCapabilities(): Promise<{ ok: true; tier: string }> {
    const creds = await this.requireCredentials();
    const [report, config] = await Promise.all([
      this.doctor.execute(),
      readKitConfig(),
    ]);
    const hw = report.hardware;
    const tier = hw?.tier ?? 'basic';
    const res = await fetch(`${creds.apiUrl}/kit/devices/capabilities`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${creds.token}`,
      },
      body: JSON.stringify({
        hardwareTier: tier,
        kitVersion: config.version,
        capabilities: {
          cpuCores: hw?.cpuCores ?? 2,
          ramGb: hw?.ramGb ?? 4,
          diskFreeGb: hw?.diskFreeGb ?? 10,
          gpuVendor: hw?.gpuVendor ?? 'none',
          profiles:
            config.activeProfiles.length > 0
              ? config.activeProfiles
              : (hw?.recommendedProfiles ?? ['worker']),
          ffmpegEncoders: hw ? [hw.ffmpegEncoder] : ['libx264'],
        },
      }),
    });
    if (!res.ok) {
      throw new Error(`Cloud rechazó capacidades (${res.status})`);
    }
    this.lastSyncAt = new Date().toISOString();
    this.lastError = null;
    return { ok: true, tier };
  }

  /**
   * Prepara un job reclamado: descarga el bundle JSON + solo los assets que
   * falten en la caché local SHA-256 (R2 directo, $0 egress) y escribe el
   * manifiesto listo para el worker local.
   */
  async prepareJobWorkspace(jobId: string): Promise<{
    workspaceDir: string;
    manifestPath: string;
    cacheHits: number;
    downloaded: number;
  }> {
    const creds = await this.requireCredentials();
    const config = await readKitConfig();
    const res = await fetch(`${creds.apiUrl}/kit/jobs/${jobId}/bundle`, {
      headers: { Authorization: `Bearer ${creds.token}` },
    });
    if (!res.ok) {
      throw new Error(`No se pudo descargar el bundle del job ${jobId} (${res.status})`);
    }
    const bundle = (await res.json()) as CloudRenderBundle;

    const cache = new AssetCacheService(
      join(kitHome(), 'cache', 'sha256'),
      config.cacheMaxGb * 1024 ** 3,
    );
    const workspaceDir = join(kitHome(), 'jobs', jobId);
    await mkdir(workspaceDir, { recursive: true });

    let cacheHits = 0;
    let downloaded = 0;
    const resolvedAssets: Array<{ assetId: number; localPath: string; sha256: string }> = [];

    for (const asset of bundle.assets) {
      const result = await cache.ensureCached({
        sha256: asset.sha256,
        fallbackKey: asset.storageKey,
        downloadUrl: asset.downloadUrl,
      });
      if (result.hit) cacheHits += 1;
      else downloaded += 1;
      resolvedAssets.push({
        assetId: asset.assetId,
        localPath: result.localPath,
        sha256: result.sha256,
      });
    }

    const manifestPath = join(workspaceDir, 'bundle.json');
    await writeFile(
      manifestPath,
      JSON.stringify({ ...bundle, resolvedAssets }, null, 2),
      'utf8',
    );
    return { workspaceDir, manifestPath, cacheHits, downloaded };
  }

  async connectEventStream(): Promise<void> {
    this.disconnectEventStream();
    const creds = await this.readCredentials();
    if (!creds) return;

    const abort = new AbortController();
    this.sseAbort = abort;

    try {
      const res = await fetch(`${creds.apiUrl}/kit/events`, {
        headers: {
          Authorization: `Bearer ${creds.token}`,
          Accept: 'text/event-stream',
        },
        signal: abort.signal,
      });
      if (!res.ok || !res.body) {
        this.connected = false;
        this.lastError = `SSE respondió ${res.status}`;
        return;
      }
      this.connected = true;
      this.lastError = null;
      this.lastSyncAt = new Date().toISOString();

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';

      while (!abort.signal.aborted) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const chunks = buffer.split('\n\n');
        buffer = chunks.pop() ?? '';
        for (const chunk of chunks) {
          if (chunk.includes('job.queued')) {
            this.lastSyncAt = new Date().toISOString();
          }
        }
      }
    } catch (error) {
      if (!abort.signal.aborted) {
        this.lastError = error instanceof Error ? error.message : String(error);
      }
    } finally {
      this.connected = false;
    }
  }

  disconnectEventStream(): void {
    if (this.sseAbort) {
      this.sseAbort.abort();
      this.sseAbort = null;
    }
    this.connected = false;
  }

  private async readCredentials(): Promise<{ apiUrl: string; token: string } | null> {
    const env = await readKitEnvRecord();
    const apiUrl = (env?.CLOUD_API_URL ?? '').trim();
    const token = (env?.CLOUD_DEVICE_TOKEN ?? '').trim();
    if (!apiUrl || !token) return null;
    return { apiUrl, token };
  }

  private async requireCredentials(): Promise<{ apiUrl: string; token: string }> {
    const creds = await this.readCredentials();
    if (!creds) {
      throw new BadRequestException(
        'Este Kit aún no está vinculado a una cuenta en la nube.',
      );
    }
    return creds;
  }
}
