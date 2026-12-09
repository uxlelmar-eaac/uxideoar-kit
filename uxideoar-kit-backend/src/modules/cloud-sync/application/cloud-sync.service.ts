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
  OFFICIAL_CLOUD_API_URL,
  OFFICIAL_CLOUD_WEB_URL,
  readKitConfig,
  readKitEnvRecord,
  writeKitConfig,
  writeKitEnvRecord,
} from '../../../common/config/kit-config.store';
import { kitHome } from '../../../common/config/kit-paths';
import { RunDoctorUseCase } from '../../doctor/application/run-doctor.use-case';
import { AssetCacheService } from '../domain/asset-cache.service';
import { verifyRenderLease } from '../domain/render-lease.verifier';

export interface CloudSessionSnapshot {
  readonly active: boolean;
  readonly reason?: 'UPDATE_REQUIRED' | 'ACCOUNT_INACTIVE' | 'DEVICE_REVOKED';
  readonly deviceId: string;
  readonly deviceName: string;
  readonly userEmail: string;
  readonly entitlements: {
    readonly tierModel: 'free-donations';
    readonly maxHeight: number;
    readonly watermarkRequired: boolean;
    readonly allowedProfiles: readonly string[];
    readonly maxDevices: number;
  };
  readonly leasePublicKeyPem: string;
  readonly minKitVersion: string;
  readonly latestKitVersion: string;
  readonly updateAvailable: boolean;
  readonly releaseUrl: string;
  readonly cloudWebUrl: string;
  readonly cloudApiUrl: string;
  readonly donationUrl: string | null;
}

export interface CloudSyncStatusDto {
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
  readonly bundleSha256?: string;
  readonly renderLease?: string;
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
  private lastSession: CloudSessionSnapshot | null = null;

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
      (
        env?.CLOUD_API_URL ??
        config.cloudApiUrl ??
        OFFICIAL_CLOUD_API_URL
      ).trim() || OFFICIAL_CLOUD_API_URL;
    const cloudWebUrl =
      (
        this.lastSession?.cloudWebUrl ??
        config.cloudWebUrl ??
        OFFICIAL_CLOUD_WEB_URL
      ).trim() || OFFICIAL_CLOUD_WEB_URL;
    const deviceId = (env?.CLOUD_DEVICE_ID ?? '').trim() || null;

    return {
      linked: Boolean(token && cloudApiUrl),
      cloudApiUrl,
      cloudWebUrl,
      deviceId,
      userEmail: this.lastSession?.userEmail ?? null,
      sessionActive: Boolean(token && (this.lastSession?.active ?? false)),
      blockReason:
        this.lastSession?.active === false
          ? (this.lastSession.reason ?? 'SESSION_INACTIVE')
          : null,
      connected: this.connected,
      activeJobId: this.activeJobId,
      lastSyncAt: this.lastSyncAt,
      outputDir: config.outputDir.trim() || defaultVideoOutputDir(),
      kitMode: config.kitMode,
      updateAvailable: this.lastSession?.updateAvailable ?? false,
      latestKitVersion: this.lastSession?.latestKitVersion ?? null,
      minKitVersion: this.lastSession?.minKitVersion ?? null,
      releaseUrl: this.lastSession?.releaseUrl ?? null,
      donationUrl: this.lastSession?.donationUrl ?? null,
      lastError: this.lastError,
    };
  }

  /**
   * Validates the device session against `GET /kit/session`.
   * Automatically adopts updated cloudWebUrl/cloudApiUrl if migrated remotely.
   */
  async verifySession(): Promise<CloudSessionSnapshot> {
    const creds = await this.requireCredentials();
    const res = await fetch(`${creds.apiUrl}/kit/session`, {
      headers: { Authorization: `Bearer ${creds.token}` },
    });
    if (res.status === 401) {
      await this.unlink();
      throw new BadRequestException(
        'La sesión de este Kit fue revocada desde la web. Vuelve a vincular tu cuenta.',
      );
    }
    if (!res.ok) {
      throw new BadRequestException(
        `No se pudo validar la sesión con la nube (${res.status}).`,
      );
    }
    const snapshot = (await res.json()) as CloudSessionSnapshot;
    this.lastSession = snapshot;
    this.lastSyncAt = new Date().toISOString();
    this.lastError = null;

    // Adopta cambios remotos de dominio automáticamente para máxima flexibilidad.
    const config = await readKitConfig();
    if (
      (snapshot.cloudApiUrl && snapshot.cloudApiUrl !== config.cloudApiUrl) ||
      (snapshot.cloudWebUrl && snapshot.cloudWebUrl !== config.cloudWebUrl)
    ) {
      await writeKitConfig({
        ...config,
        cloudApiUrl: snapshot.cloudApiUrl || config.cloudApiUrl,
        cloudWebUrl: snapshot.cloudWebUrl || config.cloudWebUrl,
      });
    }

    if (!snapshot.active && snapshot.reason === 'DEVICE_REVOKED') {
      await this.unlink();
    }
    return snapshot;
  }

  async startPairing(params: {
    cloudApiUrl?: string;
    deviceName?: string;
  }): Promise<{
    code: string;
    expiresAt: string;
    cloudApiUrl: string;
    connectWebUrl: string;
  }> {
    const config = await readKitConfig();
    const apiUrl = normalizeApiUrl(
      params.cloudApiUrl?.trim() ||
        config.cloudApiUrl ||
        OFFICIAL_CLOUD_API_URL,
    );
    const webUrl = (config.cloudWebUrl || OFFICIAL_CLOUD_WEB_URL).replace(
      /\/+$/,
      '',
    );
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
    return {
      code: body.code,
      expiresAt: body.expiresAt,
      cloudApiUrl: apiUrl,
      connectWebUrl: `${webUrl}/app/kit/connect?code=${encodeURIComponent(body.code)}`,
    };
  }

  async exchangePairing(params: {
    cloudApiUrl?: string;
    code: string;
  }): Promise<{
    status: 'pending' | 'approved';
    deviceId?: string;
  }> {
    const config = await readKitConfig();
    const apiUrl = normalizeApiUrl(
      params.cloudApiUrl?.trim() ||
        config.cloudApiUrl ||
        OFFICIAL_CLOUD_API_URL,
    );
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

    const env = await readKitEnvRecord();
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

    await this.verifySession().catch(() => undefined);
    await this.syncCapabilities().catch(err => {
      this.logger.warn(
        `No se pudieron reportar capacidades tras vincular: ${err instanceof Error ? err.message : String(err)}`,
      );
    });
    void this.connectEventStream();

    return { status: 'approved', deviceId: body.deviceId };
  }

  async unlink(): Promise<{ ok: true }> {
    this.disconnectEventStream();
    this.lastSession = null;
    const env = await readKitEnvRecord();
    if (env) {
      const next = { ...env };
      delete next.CLOUD_DEVICE_TOKEN;
      delete next.CLOUD_DEVICE_ID;
      await writeKitEnvRecord(next);
    }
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

  async prepareJobWorkspace(jobId: string): Promise<{
    workspaceDir: string;
    manifestPath: string;
    cacheHits: number;
    downloaded: number;
  }> {
    const creds = await this.requireCredentials();
    const session = this.lastSession ?? (await this.verifySession());
    if (!session.active) {
      throw new BadRequestException(
        `Render bloqueado por la nube: ${session.reason ?? 'SESSION_INACTIVE'}`,
      );
    }

    const config = await readKitConfig();
    const res = await fetch(`${creds.apiUrl}/kit/jobs/${jobId}/bundle`, {
      headers: { Authorization: `Bearer ${creds.token}` },
    });
    if (!res.ok) {
      throw new Error(
        `No se pudo descargar el bundle del job ${jobId} (${res.status})`,
      );
    }
    const bundle = (await res.json()) as CloudRenderBundle;

    if (session.leasePublicKeyPem) {
      if (!bundle.renderLease || !bundle.bundleSha256) {
        throw new Error(
          'La nube no entregó un Render Lease firmado para este trabajo.',
        );
      }
      verifyRenderLease({
        token: bundle.renderLease,
        publicKeyPem: session.leasePublicKeyPem,
        expectedDeviceId: session.deviceId,
        expectedBundleSha256: bundle.bundleSha256,
      });
    }

    const cache = new AssetCacheService(
      join(kitHome(), 'cache', 'sha256'),
      config.cacheMaxGb * 1024 ** 3,
    );
    const workspaceDir = join(kitHome(), 'jobs', jobId);
    await mkdir(workspaceDir, { recursive: true });

    let cacheHits = 0;
    let downloaded = 0;
    const resolvedAssets: Array<{
      assetId: number;
      localPath: string;
      sha256: string;
    }> = [];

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

  async connectEventStream(
    onRevoked?: () => Promise<void> | void,
  ): Promise<void> {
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
      if (res.status === 401) {
        await this.unlink();
        await onRevoked?.();
        return;
      }
      if (!res.ok || !res.body) {
        this.connected = false;
        this.lastError = `SSE respondió ${res.status}`;
        return;
      }
      this.connected = true;
      this.lastError = null;
      this.lastSyncAt = new Date().toISOString();

      const reader = (res.body as ReadableStream<Uint8Array>).getReader();
      const decoder = new TextDecoder();
      let buffer = '';

      while (!abort.signal.aborted) {
        const result = await reader.read();
        if (result.done) break;
        buffer += decoder.decode(result.value, { stream: true });
        const chunks = buffer.split('\n\n');
        buffer = chunks.pop() ?? '';
        for (const chunk of chunks) {
          if (
            chunk.includes('device.revoked') ||
            chunk.includes('session.invalidated')
          ) {
            await this.unlink();
            await onRevoked?.();
            return;
          }
          if (chunk.includes('policy.updated')) {
            void this.verifySession().catch(() => undefined);
          }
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

  private async readCredentials(): Promise<{
    apiUrl: string;
    token: string;
  } | null> {
    const env = await readKitEnvRecord();
    const apiUrl = (env?.CLOUD_API_URL ?? '').trim();
    const token = (env?.CLOUD_DEVICE_TOKEN ?? '').trim();
    if (!apiUrl || !token) return null;
    return { apiUrl, token };
  }

  private async requireCredentials(): Promise<{
    apiUrl: string;
    token: string;
  }> {
    const creds = await this.readCredentials();
    if (!creds) {
      throw new BadRequestException(
        'Este Kit aún no está vinculado a una cuenta en la nube.',
      );
    }
    return creds;
  }
}
