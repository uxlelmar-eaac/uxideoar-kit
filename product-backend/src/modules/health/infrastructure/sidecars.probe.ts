import { Injectable } from '@nestjs/common';
import {
  SidecarJobClient,
  sidecarEndpointFromEnv,
  type SidecarEndpoint,
  type SidecarHealth,
} from '../../../common/infrastructure/sidecar/sidecar-job.client';

/** `off`: no URL configured; `down`: configured but not answering; `up`: ready. */
export type SidecarState = 'off' | 'up' | 'down';

export interface SidecarStatus {
  readonly state: SidecarState;
  /** Tasks the sidecar can run now (the GPU worker lists only what its models allow). */
  readonly tasks: readonly string[];
}

export interface SidecarsStatus {
  readonly motion: SidecarStatus;
  readonly manim: SidecarStatus;
  readonly gpu: SidecarStatus;
  /** Local voice cloning (Chatterbox Multilingual, CPU or GPU). */
  readonly voiceClone: SidecarStatus;
  /** Avatar background matting (BiRefNet lite + rembg, CPU). */
  readonly matte: SidecarStatus;
}

export type SidecarHealthCheck = (endpoint: SidecarEndpoint) => Promise<SidecarHealth>;

const SIDECAR_ENV = {
  motion: ['MOTION_RENDERER_URL', 'MOTION_RENDERER_TOKEN'],
  manim: ['MANIM_RENDERER_URL', 'MANIM_RENDERER_TOKEN'],
  gpu: ['GPU_WORKER_URL', 'GPU_WORKER_TOKEN'],
  voiceClone: ['VOICE_CLONE_URL', 'VOICE_CLONE_TOKEN'],
  matte: ['MATTE_URL', 'MATTE_TOKEN'],
} as const;

const CACHE_MS = 30_000;

/** Health of the animation and voice sidecars; short cache, since they come and go independently of the API. */
@Injectable()
export class SidecarsProbe {
  private cached: { at: number; status: SidecarsStatus } | null = null;

  constructor(
    private readonly check: SidecarHealthCheck = (endpoint) => new SidecarJobClient().health(endpoint),
    private readonly now: () => number = Date.now,
  ) {}

  async status(): Promise<SidecarsStatus> {
    if (this.cached && this.now() - this.cached.at < CACHE_MS) return this.cached.status;
    const [motion, manim, gpu, voiceClone, matte] = await Promise.all(
      (['motion', 'manim', 'gpu', 'voiceClone', 'matte'] as const).map((name) =>
        this.one(SIDECAR_ENV[name][0], SIDECAR_ENV[name][1]),
      ),
    );
    const status = { motion, manim, gpu, voiceClone, matte };
    this.cached = { at: this.now(), status };
    return status;
  }

  private async one(urlVar: string, tokenVar: string): Promise<SidecarStatus> {
    const endpoint = sidecarEndpointFromEnv(urlVar, tokenVar);
    if (!endpoint) return { state: 'off', tasks: [] };
    const health = await this.check(endpoint);
    return { state: health.ok ? 'up' : 'down', tasks: health.ok ? health.tasks : [] };
  }
}
