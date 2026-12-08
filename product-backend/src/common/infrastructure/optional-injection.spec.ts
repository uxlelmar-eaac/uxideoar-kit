import 'reflect-metadata';
import { GetHealthStatusUseCase } from '../../modules/health/application/get-health-status.use-case';
import { NarrationPrepass } from '../../modules/render/application/narration-prepass';
import { RenderJobService } from '../../modules/render/application/render-job.service';
import { RenderJobWorker } from '../../modules/render/application/render-job.worker';
import { SceneAnimator } from '../../modules/render/application/scene-animator';
import { SceneClipPrefetch } from '../../modules/render/application/scene-clip-prefetch';
import { FfmpegRenderEngine } from '../../modules/render/infrastructure/ffmpeg-render-engine';

/**
 * `X | null` parameters are emitted as `Object` in `design:paramtypes`, so an
 * `@Optional()` dependency without `@Inject(token)` is silently injected as
 * null. Every such parameter must name its token.
 */
describe('optional constructor dependencies', () => {
  it.each([
    GetHealthStatusUseCase,
    NarrationPrepass,
    RenderJobService,
    RenderJobWorker,
    SceneAnimator,
    SceneClipPrefetch,
    FfmpegRenderEngine,
  ])('%p names a token for every parameter Nest cannot infer', (target) => {
    const types = (Reflect.getMetadata('design:paramtypes', target) ?? []) as unknown[];
    const tokens = (Reflect.getMetadata('self:paramtypes', target) ?? []) as { index: number }[];
    const named = new Set(tokens.map((token) => token.index));
    const blind = types.flatMap((type, index) => (type === Object && !named.has(index) ? [index] : []));
    expect(blind).toEqual([]);
  });
});
