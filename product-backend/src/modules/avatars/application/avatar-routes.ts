import { Injectable } from '@nestjs/common';
import { sidecarEndpointFromEnv } from '../../../common/infrastructure/sidecar/sidecar-job.client';
import { AiImageCredentials } from '../../ai/application/ai-image-credentials';
import {
  orderRoutesByCost,
  type AvatarImageRoute,
} from '../domain/avatar-image-route';
import { GpuAvatarRoute } from '../infrastructure/gpu-avatar.route';
import {
  GeminiAvatarRoute,
  GrokAvatarRoute,
  OpenAiAvatarRoute,
} from '../infrastructure/avatar-route.providers';

export interface RouteSummary {
  readonly id: string;
  readonly costUsd: number;
}

/**
 * The image routes a user can spend on, cheapest first (AV-1.3): the
 * deployment's GPU worker, then the user's own Gemini, Grok and OpenAI keys.
 * No provider gives image output for free today (checked 2026-11-19); when
 * one does, its quota errors move the job to the next route on their own.
 */
@Injectable()
export class AvatarRoutes {
  constructor(private readonly credentials: AiImageCredentials) {}

  async forUser(userId: number): Promise<AvatarImageRoute[]> {
    const routes: AvatarImageRoute[] = [];
    const gpu = sidecarEndpointFromEnv('GPU_WORKER_URL', 'GPU_WORKER_TOKEN');
    if (gpu) routes.push(new GpuAvatarRoute(gpu));
    for (const credentials of await this.credentials.all(userId)) {
      if (credentials.providerId === 'gemini')
        routes.push(new GeminiAvatarRoute(credentials));
      else if (credentials.providerId === 'grok')
        routes.push(new GrokAvatarRoute(credentials));
      else routes.push(new OpenAiAvatarRoute(credentials));
    }
    return orderRoutesByCost(routes, false);
  }

  async summary(userId: number): Promise<RouteSummary[]> {
    return (await this.forUser(userId)).map(route => ({
      id: route.id,
      costUsd: route.estimatedCostUsd,
    }));
  }
}
