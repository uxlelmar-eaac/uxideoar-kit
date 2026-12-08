import {
  SidecarJobClient,
  SidecarJobError,
  type SidecarEndpoint,
} from '../../../common/infrastructure/sidecar/sidecar-job.client';
import {
  AvatarRouteError,
  type AvatarImageRequest,
  type AvatarImageResult,
  type AvatarImageRoute,
} from '../domain/avatar-image-route';

const GPU_IMAGE_WAIT_MS = 10 * 60_000;

/**
 * The deployment's own GPU worker (AV-1.5): FLUX.1-schnell for candidates
 * from text, Qwen-Image-Edit for shots with the anchor as reference. Free
 * for the user, so it always goes first.
 */
export class GpuAvatarRoute implements AvatarImageRoute {
  readonly id = 'gpu' as const;
  readonly acceptsReferences = true;
  readonly supportsSeed = true;
  readonly estimatedCostUsd = 0;
  constructor(
    private readonly endpoint: SidecarEndpoint,
    private readonly client: SidecarJobClient = new SidecarJobClient(),
  ) {}

  async generate(request: AvatarImageRequest): Promise<AvatarImageResult> {
    const model =
      request.references.length > 0 ? 'qwen-image-edit' : 'flux.1-schnell';
    try {
      const result = await this.client.run(
        this.endpoint,
        'avatar-image',
        {
          model,
          prompt: request.prompt,
          referencesBase64: request.references.map(bytes =>
            bytes.toString('base64'),
          ),
          seed: request.seed,
          width: 1024,
          height: 1024,
        },
        GPU_IMAGE_WAIT_MS,
      );
      return {
        bytes: result.bytes,
        routeId: this.id,
        costUsd: 0,
        seed: request.seed,
      };
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      throw new AvatarRouteError(
        this.id,
        error instanceof SidecarJobError && /fetch|ECONN|reach/i.test(message)
          ? 'unavailable'
          : 'error',
        message,
      );
    }
  }
}
