import { writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import type { RenderArtifact, RenderJob } from '../domain/render-job.type';
import type { RenderScene } from '../domain/render-storyboard';
import { visualStyleOrNull } from '../domain/visual-style';
import type { ClipPlan } from './ffmpeg-scene-motion';
import { manifestScenes } from './render-finish.steps';
import type { JobNarration } from './render-narration';

/** Writes `manifest.json` next to the artifacts and returns its path. */
export const writeRenderManifest = async (params: {
  job: RenderJob;
  jobDirectory: string;
  templateId: string;
  size: { width: number; height: number };
  durationSeconds: number;
  pictured: readonly RenderScene[];
  sceneSeconds: readonly number[];
  clipPlans: readonly (ClipPlan | null)[];
  narration: JobNarration | null;
  narrationError: string | null;
  video: RenderArtifact;
  subtitles: RenderArtifact;
}): Promise<string> => {
  const { job, narration, video, subtitles } = params;
  const manifestPath = join(params.jobDirectory, 'manifest.json');
  await writeFile(
    manifestPath,
    JSON.stringify(
      {
        jobId: job.id,
        templateId: params.templateId,
        visualStyleId: visualStyleOrNull(job.source.visualStyleId)?.id ?? null,
        frame: { width: params.size.width, height: params.size.height },
        durationSeconds: params.durationSeconds,
        finish: {
          quality: job.source.quality ?? null,
          captionStyle: job.source.captionStyle ?? null,
          brand: job.source.brand ?? null,
          cover: job.source.cover ?? null,
          clipRange: job.source.clipRange ?? null,
        },
        animation: job.source.animation ?? null,
        scenes: manifestScenes(params.pictured, params.sceneSeconds, params.clipPlans),
        narrationError: params.narrationError,
        narration:
          narration === null
            ? null
            : {
                voiceId: narration.voiceId,
                durationSeconds: Number(narration.durationSeconds.toFixed(3)),
              },
        video: { relativePath: video.relativePath, checksumSha256: video.checksumSha256 },
        subtitles: {
          relativePath: subtitles.relativePath,
          checksumSha256: subtitles.checksumSha256,
        },
      },
      null,
      2,
    ),
    'utf8',
  );
  return manifestPath;
};
