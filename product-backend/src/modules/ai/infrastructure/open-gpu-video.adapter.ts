import { SidecarJobClient, SidecarJobError } from '../../../common/infrastructure/sidecar/sidecar-job.client';
import { videoModelFor } from '../domain/video-generation';
import {
  VideoGenerationRequestError,
  trimBase,
  type GeneratedClip,
  type VideoCredentials,
  type VideoProviderAdapter,
  type VideoRequest,
} from './video-provider.adapters';

/** Wan 2.2 at 720p takes minutes on one card; past this the scene moves locally. */
const OPEN_GPU_MAX_WAIT_MS = 15 * 60_000;

/**
 * Image to video on the deployment's own GPU worker (`uxideoar-gpu`), with
 * open weights (Wan 2.2, Apache-2.0). The worker answers at 30 fps because it
 * interpolates with RIFE, so the render does not interpolate again.
 */
export class OpenGpuVideoAdapter implements VideoProviderAdapter {
  constructor(private readonly sidecar: SidecarJobClient) {}

  async generate(credentials: VideoCredentials, request: VideoRequest, signal?: AbortSignal): Promise<GeneratedClip> {
    try {
      const clip = await this.sidecar.run(
        { baseUrl: trimBase(credentials.baseUrl), token: credentials.apiKey },
        'image-to-video',
        {
          model: videoModelFor('open-gpu'),
          prompt: request.prompt,
          image: { data: request.image.toString('base64'), mimeType: request.mimeType },
          seconds: request.seconds,
          framesPerSecond: 30,
          aspectRatio: request.aspectRatio,
        },
        OPEN_GPU_MAX_WAIT_MS,
        signal,
      );
      return { bytes: clip.bytes, seconds: clip.seconds, framesPerSecond: clip.framesPerSecond };
    } catch (error) {
      if (error instanceof SidecarJobError) throw new VideoGenerationRequestError(error.message);
      throw error;
    }
  }
}
