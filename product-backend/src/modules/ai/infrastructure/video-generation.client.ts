import { SidecarJobClient } from '../../../common/infrastructure/sidecar/sidecar-job.client';
import type { VideoProviderId } from '../domain/video-generation';
import { OpenGpuVideoAdapter } from './open-gpu-video.adapter';
import {
  GeminiVideoAdapter,
  GrokVideoAdapter,
  VideoHttp,
  type GeneratedClip,
  type VideoCredentials,
  type VideoProviderAdapter,
  type VideoRequest,
} from './video-provider.adapters';

export { VideoGenerationRequestError } from './video-provider.adapters';
export type { GeneratedClip, VideoCredentials, VideoRequest } from './video-provider.adapters';

/** Sends one still to the provider of the credentials, waits for the clip and returns its MP4 bytes. */
export class VideoGenerationClient {
  private readonly adapters: Record<VideoProviderId, VideoProviderAdapter>;

  constructor(
    fetchImpl: typeof fetch = fetch,
    sleep: (ms: number) => Promise<void> = (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
    now: () => number = Date.now,
  ) {
    const http = new VideoHttp(fetchImpl, sleep, now);
    this.adapters = {
      grok: new GrokVideoAdapter(http),
      gemini: new GeminiVideoAdapter(http),
      'open-gpu': new OpenGpuVideoAdapter(new SidecarJobClient(fetchImpl, sleep, now)),
    };
  }

  generate(credentials: VideoCredentials, request: VideoRequest, signal?: AbortSignal): Promise<GeneratedClip> {
    return this.adapters[credentials.providerId].generate(credentials, request, signal);
  }
}
