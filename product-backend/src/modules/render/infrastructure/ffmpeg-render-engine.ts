import { Inject, Injectable, Optional } from '@nestjs/common';
import { mkdir, rename, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { rendersDir } from '../../../common/infrastructure/object-storage/storage-paths';
import { brandHasLogo, outputSize } from '../domain/render-finish';
import {
  RENDER_ARTIFACT_KIND,
  renderLookOrDefault,
  type RenderArtifact,
  type RenderJob,
} from '../domain/render-job.type';
import { fallbackRenderTemplate, findRenderTemplate } from '../domain/render-template';
import {
  FFPROBE_MEDIA_ARGS,
  buildTrimArgs,
  parseProbeOutput,
  shiftSrt,
  type MediaProbe,
} from './ffmpeg-finish';
import {
  coverArgs,
  describeArtifact,
  wrapWithBrandSegments,
  writeTimedCues,
} from './render-finish.steps';
import { BASE_VIDEO_FILE, runSubtitleFinalPass } from './subtitle-final-pass';
import { classicSubtitles } from '../domain/render-subtitles';
import { writeRenderManifest } from './render-manifest';
import { syncRenderArtifactsToObjectStorage } from './render-object-storage';
import { firstWords } from './narration-words';
import { narrateJob, type JobNarration } from './render-narration';
import {
  buildStoryboard,
  storyboardToScript,
  type RenderScene,
} from '../domain/render-storyboard';
import {
  VOICE_ENGINE,
  probeAudioDuration,
  runCommandWithSpawn,
  type VoiceEngine,
} from './edge-tts.voice-engine';
import { sceneMontageArgs } from './ffmpeg-scene-segments';
import { SEGMENT_CACHE_FOLDER } from './scene-segment-cache';
import { planSceneClips, type ClipLookup } from './ffmpeg-scene-motion';
import { captionsToSrt } from '../../audio-tracks/domain/captions';
import { visualStyleOrNull } from '../domain/visual-style';
import { COVER_HOLD_SECONDS, captionAfterCover, coverHook } from './cover-card';
import {
  JobProcessRegistry,
  runProcessWithSpawn,
  type ProcessRunner,
} from './process-runner';
import {
  buildSubtitleFile,
  distributeSceneSeconds,
  estimateDurationSeconds,
} from './ffmpeg-timing';

export type { ProcessRunner };
export {
  buildSubtitleFile,
  distributeSceneSeconds,
  estimateDurationSeconds,
  wrapScriptForFrame,
} from './ffmpeg-timing';

/** Token so the worker depends on the port, not on ffmpeg. */
export const RENDER_ENGINE = 'RenderEngine';

/** Reporta avance; el worker lo guarda y el cliente lo ve en vivo. */
export type RenderProgressReporter = (stage: string, progress: number) => Promise<void>;

/** Resolves a scene background to a file on disk, or null when there is none. */
export type BackgroundLookup = ClipLookup;

export interface RenderEngine {
  render(
    job: RenderJob,
    onProgress?: RenderProgressReporter,
    backgrounds?: BackgroundLookup,
    musicPath?: string | null,
    narrationPath?: string | null,
  ): Promise<readonly RenderArtifact[]>;
}

/**
 * Renders a job with the frame and style of its template, one scene per frame
 * block, encoded to H.264 and narrated when the job asks for it. Adding a
 * template does not change this class: it changes the catalog.
 */
@Injectable()
export class FfmpegRenderEngine implements RenderEngine {
  private workspaceRoot = rendersDir();
  private runProcess: ProcessRunner = runProcessWithSpawn;
  private probeDuration: (audioPath: string) => Promise<number> = probeAudioDuration;
  private probeMedia: MediaProbe = async (path) =>
    parseProbeOutput(await runCommandWithSpawn('ffprobe', [...FFPROBE_MEDIA_ARGS, path]));
  private fontFile =
    process.env.RENDER_FONT_FILE ?? '/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf';

  /**
   * The voice engine is injected through its token and is optional: without it
   * the engine still renders silent videos, which keeps tests and deployments
   * without edge-tts working.
   */
  constructor(
    @Optional() @Inject(VOICE_ENGINE) private readonly voiceEngine: VoiceEngine | null = null,
    @Optional()
    @Inject(JobProcessRegistry)
    private readonly processRegistry: JobProcessRegistry | null = null,
  ) {}

  configure(options: {
    workspaceRoot?: string;
    runProcess?: ProcessRunner;
    fontFile?: string;
    probeDuration?: (audioPath: string) => Promise<number>;
    probeMedia?: MediaProbe;
  }): this {
    if (options.workspaceRoot) this.workspaceRoot = options.workspaceRoot;
    if (options.runProcess) this.runProcess = options.runProcess;
    if (options.fontFile) this.fontFile = options.fontFile;
    if (options.probeDuration) this.probeDuration = options.probeDuration;
    if (options.probeMedia) this.probeMedia = options.probeMedia;
    return this;
  }

  async render(
    job: RenderJob,
    onProgress?: RenderProgressReporter,
    backgrounds?: BackgroundLookup,
    musicPath: string | null = null,
    narrationPath: string | null = null,
  ): Promise<readonly RenderArtifact[]> {
    const signal = this.processRegistry?.begin(job.id);
    try {
      return await this.renderWithSignal(
        job,
        onProgress,
        backgrounds,
        musicPath,
        narrationPath,
        signal,
      );
    } finally {
      this.processRegistry?.end(job.id);
    }
  }

  private async renderWithSignal(
    job: RenderJob,
    onProgress: RenderProgressReporter | undefined,
    backgrounds: BackgroundLookup | undefined,
    musicPath: string | null,
    narrationPath: string | null,
    signal: AbortSignal | undefined,
  ): Promise<readonly RenderArtifact[]> {
    const report = async (stage: string, progress: number): Promise<void> => {
      if (onProgress) {
        await onProgress(stage, progress);
      }
    };
    const run = (command: string, args: readonly string[]) =>
      this.runProcess(command, args, signal ? { signal } : undefined);
    const template = findRenderTemplate(job.source.templateId) ?? fallbackRenderTemplate();
    const scenes = job.scenes ?? buildStoryboard(job.source.scriptText).scenes;
    const jobDirectory = join(this.workspaceRoot, job.id);
    await mkdir(jobDirectory, { recursive: true });

    await report('voice', 10);
    // Una narración que no llega no debe tirar el trabajo entero: se entrega el
    // video mudo y el motivo queda escrito en el manifiesto.
    let narration: JobNarration | null = null;
    let narrationError: string | null = null;
    try {
      narration = await this.narrate(job, jobDirectory, scenes, narrationPath, signal);
    } catch (error) {
      narrationError = error instanceof Error ? error.message : String(error);
      this.logNarrationFailure(job.id, narrationError);
    }
    const seconds =
      narration !== null
        ? Math.max(1, Math.ceil(narration.durationSeconds))
        : estimateDurationSeconds(storyboardToScript({ scenes }));
    const bodySeconds =
      narration?.sceneSeconds?.length === scenes.length
        ? [...narration.sceneSeconds]
        : distributeSceneSeconds(scenes, seconds);
    const hook = coverHook(scenes.map((scene) => scene.text).join(' '));
    const pictured = [
      { index: 0, text: hook, backgroundId: null },
      ...scenes.map((scene, index) => ({ ...scene, index: index + 1 })),
    ];
    // The voice starts under the cover card: the first scene gives it that time back,
    // otherwise -shortest cuts the last scene and the captions run past the end.
    if (narration !== null)
      bodySeconds[0] = Math.max(1, bodySeconds[0] - COVER_HOLD_SECONDS);
    const sceneSeconds = [COVER_HOLD_SECONDS, ...bodySeconds];
    const durationSeconds = sceneSeconds.reduce((sum, value) => sum + value, 0);

    const subtitlesPath = join(jobDirectory, 'subtitles.srt');
    // Word timings only hold when the narration that produced them is the one playing;
    // without an audio track they are the user's edited cues and always apply.
    const ownCaptions = narration !== null || !job.source.audioTrackId;
    // Else the words of the voice the render read itself (edge-tts timings).
    const captions = firstWords(
      ownCaptions ? job.source.captions : null,
      narration?.words,
    );
    const spoken = pictured.map((scene, index) =>
      narration !== null && index === 1
        ? { ...scene, text: captionAfterCover(hook, scene.text) }
        : scene,
    );
    const sourceSrt = captions
      ? captionsToSrt(captions)
      : buildSubtitleFile(spoken, sceneSeconds);
    let srt = sourceSrt;
    await writeFile(subtitlesPath, srt, 'utf8');

    const quality = job.source.quality ?? null;
    const size = outputSize(template.frame, quality);
    const brand = job.source.brand ?? null;
    const logoPath = brandHasLogo(brand) ? (backgrounds?.pathFor(brand.logoAssetId!) ?? null) : null;

    await report('frames', 40);
    const clipPlans = await planSceneClips(pictured, sceneSeconds, backgrounds, jobDirectory, run);
    // Scenes, cut, logo and intro/outro land in the clean base; subtitles come last.
    const videoPath = join(jobDirectory, BASE_VIDEO_FILE);
    // Animated renders encode scene by scene into a shared cache: a retry resumes at the first missing scene.
    const montage = {
      cacheDirectory: join(this.workspaceRoot, SEGMENT_CACHE_FOLDER),
      run,
      onSceneDone: (done: number, total: number) => report('frames', 40 + Math.round((35 * done) / total)),
    };
    await run(
      'ffmpeg',
      await sceneMontageArgs({
        backgrounds,
        musicPath,
        scenes: pictured,
        template,
        look: renderLookOrDefault(job.source.lookId),
        visualStyle: visualStyleOrNull(job.source.visualStyleId),
        sceneSeconds,
        videoPath,
        narrationPath: narration?.audioPath ?? null,
        musicVolume: job.source.musicVolume ?? null,
        ducking: job.source.ducking ?? null,
        quality,
        logo: logoPath !== null && brand !== null ? { path: logoPath, brand } : null,
        animation: job.source.animation ?? null,
        clipPlans,
      }, montage),
    );

    await report('finishing', 80);
    const range = job.source.clipRange ?? null;
    if (range !== null) {
      const cutPath = join(jobDirectory, 'video.cut.mp4');
      await run('ffmpeg', buildTrimArgs({ inputPath: videoPath, outputPath: cutPath, range, quality }));
      await rename(cutPath, videoPath);
      srt = shiftSrt(srt, range, 0);
    }

    const thumbnailPath = join(jobDirectory, 'thumbnail.png');
    await run(
      'ffmpeg',
      await coverArgs({ job, jobDirectory, videoPath, outputPath: thumbnailPath, size, backgrounds, fontFile: this.fontFile }),
    );

    const wrapped = await wrapWithBrandSegments({
      brand,
      backgrounds,
      probeMedia: this.probeMedia,
      run,
      jobDirectory,
      videoPath,
      size,
      quality,
      srt,
    });
    srt = wrapped.srt;
    await writeFile(subtitlesPath, srt, 'utf8');
    await writeTimedCues({
      jobDirectory,
      srt: sourceSrt,
      captions,
      range,
      introMs: wrapped.introMs,
    });
    const finalPath = join(jobDirectory, 'video.mp4');
    await runSubtitleFinalPass(run, {
      jobDirectory,
      inputPath: videoPath,
      outputPath: finalPath,
      subtitles: job.source.captionStyle ?? classicSubtitles(),
      srt,
      canvas: size,
      quality,
    });

    await report('muxing', 90);
    const base = await describeArtifact(jobDirectory, videoPath, RENDER_ARTIFACT_KIND.VIDEO_BASE);
    const video = await describeArtifact(jobDirectory, finalPath, RENDER_ARTIFACT_KIND.VIDEO);
    const thumbnail = await describeArtifact(jobDirectory, thumbnailPath, RENDER_ARTIFACT_KIND.THUMBNAIL);
    const subtitles = await describeArtifact(jobDirectory, subtitlesPath, RENDER_ARTIFACT_KIND.SUBTITLES);

    const manifestPath = await writeRenderManifest({
      job,
      jobDirectory,
      templateId: template.id,
      size,
      durationSeconds,
      pictured,
      sceneSeconds,
      clipPlans,
      narration,
      narrationError,
      video,
      subtitles,
    });
    const manifest = await describeArtifact(jobDirectory, manifestPath, RENDER_ARTIFACT_KIND.MANIFEST);

    const artifacts = [video, thumbnail, subtitles, manifest, base];
    await syncRenderArtifactsToObjectStorage(job.id, artifacts);

    await report('done', 100);
    return artifacts;
  }

  /** Deja rastro de la narración perdida sin tumbar el proceso. */
  private logNarrationFailure(jobId: string, reason: string): void {
    process.stderr.write(`render ${jobId}: narration skipped (${reason.slice(0, 160)})\n`);
  }

  /** Narrates only when the job asks for it and a voice engine is available. */
  private narrate(
    job: RenderJob,
    jobDirectory: string,
    scenes: readonly RenderScene[],
    narrationPath: string | null,
    signal?: AbortSignal,
  ): Promise<JobNarration | null> {
    const deps = { voiceEngine: this.voiceEngine, runProcess: this.runProcess, probeDuration: this.probeDuration };
    return narrateJob(deps, job, jobDirectory, scenes, narrationPath, signal);
  }
}
