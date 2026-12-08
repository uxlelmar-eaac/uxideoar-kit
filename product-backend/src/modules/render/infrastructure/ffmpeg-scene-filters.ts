import type { RenderScene } from '../domain/render-storyboard';
import type { RenderTemplate } from '../domain/render-template';
import type { VisualStyle } from '../domain/visual-style';
import { ffmpegColour, visualStyleFilter } from './ffmpeg-visual-style-filters';
import {
  outputSize,
  type RenderBrand,
  type RenderQuality,
} from '../domain/render-finish';
import {
  encoderArgs,
  logoOverlayFilters,
  qualityFilter,
} from './ffmpeg-finish';
import { isClipPath } from './ffmpeg-scene-cues';
import { sceneAudioGraph } from './ffmpeg-scene-audio';
import { MOTION_AMPLITUDE, continuousMotions, isAnimated, type SceneAnimation } from '../domain/scene-animation';
import {
  FRAMES_PER_SECOND,
  atmosphereFilter,
  cameraMotion,
  clipShotFilter,
  holdSceneFilter,
  motionInterpolation,
  shotInterpolation,
  type ClipPlan,
} from './ffmpeg-scene-motion';
import { ANIMATED_FADE_SECONDS, SCENE_FADE_SECONDS, crossfadeOverlaps, joinSceneVideo } from './ffmpeg-scene-join';

export { ANIMATED_FADE_SECONDS, SCENE_FADE_SECONDS, joinSceneVideo, isClipPath };

const MUSIC_VOLUME = 0.22;

/** Enough of a background catalog for the filter graph. The engine's lookup matches this. */
export interface SceneBackgroundLookup {
  pathFor(assetId: number): string | null;
}

/** What the scene montage needs; the engine builds it once per render. */
export interface SceneFilterParams {
  backgrounds?: SceneBackgroundLookup;
  musicPath?: string | null;
  narrationPath: string | null;
  sceneSeconds: readonly number[];
  scenes: readonly RenderScene[];
  template: RenderTemplate;
  /** `plano` keeps the push-in. `fijo` is a still. `barra` adds a lower third. */
  look?: string;
  /**
   * Replaces the look's colour (`mono`, `calido`), the background of scenes
   * without image. Motion and the lower third still follow
   * the look.
   */
  visualStyle?: VisualStyle | null;
  videoPath: string;
  /** Background level; null keeps `MUSIC_VOLUME`. */
  musicVolume?: number | null;
  /** Lower the background under the voice; null means yes. */
  ducking?: boolean | null;
  /** Output frame rate, size and weight. Null keeps the template frame. */
  quality?: RenderQuality | null;
  /** Brand logo laid over the finished picture. */
  logo?: { path: string; brand: RenderBrand } | null;
  /** Local or AI animation: eased moves and atmosphere on stills. Null keeps the classic push-in. */
  animation?: SceneAnimation | null;
  /** AI clip per scene index (null where the scene is a still or a library clip). */
  clipPlans?: readonly (ClipPlan | null)[];
}

/** Where a scene chain writes its inputs and filters. */
export interface SceneGraphSink {
  /** Appends one input and returns its index in the graph. */
  readonly addInput: (...inputArgs: string[]) => number;
  readonly filters: string[];
}

/** Timing and per-scene chains shared by the single command and the segments. */
export const prepareSceneGraph = (params: SceneFilterParams) => {
  const {
    backgrounds,
    sceneSeconds: nominalSeconds,
    scenes,
    template,
    look = 'plano',
    visualStyle = null,
  } = params;
  const frame = template.frame;
  const background =
    visualStyle === null ? frame.background : ffmpegColour(visualStyle.fallbackBackground);
  const imagePaths = scenes.map(scene => {
    const backgroundId = scene.backgroundId;
    return backgroundId === null
      ? null
      : (backgrounds?.pathFor(backgroundId) ?? null);
  });

  const animation = isAnimated(params.animation) ? params.animation : null;
  const fadeSeconds =
    animation === null ? SCENE_FADE_SECONDS : ANIMATED_FADE_SECONDS;
  const transitions = scenes.map(scene => scene.transition);
  // Each scene also covers the crossfade into it, so the video lasts the sum of the scenes.
  const overlaps = crossfadeOverlaps(nominalSeconds, transitions, fadeSeconds);
  const sceneSeconds = nominalSeconds.map((value, index) =>
    Number((value + overlaps[index]).toFixed(3)),
  );
  const clipPlans = params.clipPlans ?? [];
  const motions =
    animation === null
      ? scenes.map(scene => scene.motion)
      : continuousMotions(scenes.map(scene => scene.motion), animation.intensity);
  const amplitude = animation === null ? null : MOTION_AMPLITUDE[animation.intensity];
  // Animated stills are padded at twice the frame: zoompan rounds to whole
  // pixels, and the larger source keeps the eased move from stepping.
  const work = animation === null ? 1 : 2;
  const workWidth = frame.width * work;
  const workHeight = frame.height * work;
  const interpolation = motionInterpolation();

  /** Pushes the chain of scene `index` into `sink`, ending on the `[label]` pad. */
  const buildScene = (index: number, sink: SceneGraphSink, label: string): void => {
    const addInput = (...inputArgs: string[]): number => sink.addInput(...inputArgs);
    const filters = sink.filters;
    const imagePath = imagePaths[index];

    /**
     * The AI shots of a scene played back to back, each one cut to what is
     * left of the scene, then the last frame moving locally when they fall short.
     */
    const clipSceneSource = (index: number, plan: ClipPlan): string => {
      const seconds = sceneSeconds[index];
      const segments: string[] = [];
      let left = seconds;
      for (const shot of plan.shots) {
        if (plan.fit.kind === 'trim' && left <= 0) break;
        const input =
          plan.fit.kind === 'trim'
            ? addInput('-t', String(Number(Math.min(shot.seconds, left).toFixed(3))), '-i', shot.path)
            : addInput('-i', shot.path);
        left -= shot.seconds;
        segments.push(
          `[${input}:v]${clipShotFilter(plan.fit, frame.width, frame.height, shotInterpolation(shot, interpolation))}`,
        );
      }
      if (plan.fit.kind === 'hold' && plan.holdFrame !== null) {
        const holdSeconds = plan.fit.seconds;
        const input = addInput(
          '-loop',
          '1',
          '-framerate',
          String(FRAMES_PER_SECOND),
          '-t',
          String(holdSeconds),
          '-i',
          plan.holdFrame,
        );
        const move = cameraMotion(
          motions[index],
          look,
          frame.width,
          frame.height,
          holdSeconds,
          amplitude ?? MOTION_AMPLITUDE.media,
        );
        segments.push(
          `[${input}:v]scale=${frame.width * 2}:${frame.height * 2}:force_original_aspect_ratio=increase,` +
            `crop=${frame.width * 2}:${frame.height * 2},setsar=1,${move},format=yuv420p`,
        );
      }
      if (segments.length === 1) return `${segments[0]},${holdSceneFilter(seconds)}`;
      segments.forEach((segment, part) => filters.push(`${segment}[c${index}p${part}]`));
      const labels = segments.map((_, part) => `[c${index}p${part}]`).join('');
      return `${labels}concat=n=${segments.length}:v=1:a=0,${holdSceneFilter(seconds)}`;
    };

    /** The moving picture of one scene, from its input label, before style and grade. */
    const sceneSource = (index: number, imagePath: string | null): string => {
      const seconds = sceneSeconds[index];
      const plan = clipPlans[index] ?? null;
      if (plan !== null) return clipSceneSource(index, plan);
      const motion = cameraMotion(motions[index], look, frame.width, frame.height, seconds, amplitude);
      if (imagePath === null) {
        const input = addInput(
          '-f',
          'lavfi',
          '-i',
          `color=c=${background}:s=${frame.width}x${frame.height}:d=${seconds}:r=${FRAMES_PER_SECOND}`,
        );
        return `[${input}:v]${motion}`;
      }
      if (isClipPath(imagePath)) {
        // A short clip loops until the scene ends; its own sound is never mapped.
        const input = addInput('-stream_loop', '-1', '-t', String(seconds), '-i', imagePath);
        return (
          `[${input}:v]scale=${frame.width}:${frame.height}:force_original_aspect_ratio=increase,` +
          `crop=${frame.width}:${frame.height},fps=${FRAMES_PER_SECOND},setsar=1`
        );
      }
      const input = addInput('-loop', '1', '-framerate', String(FRAMES_PER_SECOND), '-t', String(seconds), '-i', imagePath);
      return (
        `[${input}:v]scale=${workWidth}:${workHeight}:force_original_aspect_ratio=decrease,` +
        `pad=${workWidth}:${workHeight}:(ow-iw)/2:(oh-ih)/2:color=${background},setsar=1,${motion}`
      );
    };

    const plan = clipPlans[index] ?? null;
    const source = sceneSource(index, imagePath);
    // An engine-drawn clip already carries the style's palette; a filter on top would repaint it.
    const designed = plan?.isDesigned === true;
    const styled =
      visualStyle === null || designed
        ? source
        : `${source},${visualStyleFilter(visualStyle, {
            sceneIndex: index,
            width: frame.width,
            height: frame.height,
            seconds: sceneSeconds[index],
          })}`;
    // The bar goes after the style so it stays a plain dark band under the cue.
    const framed =
      look === 'barra'
        ? `${styled},drawbox=x=0:y=ih*0.78:w=iw:h=ih*0.22:color=black@0.55:t=fill`
        : styled;
    const grade =
      visualStyle !== null || designed
        ? null
        : look === 'mono'
        ? 'hue=s=0'
        : look === 'calido'
          ? 'eq=saturation=1.15:gamma=1.05,colorbalance=rs=0.06:bs=-0.04'
          : null;
    const graded = grade === null ? framed : `${framed},${grade}`;
    // Stills get the atmosphere; a clip already moves on its own.
    const still = plan === null && !(imagePath !== null && isClipPath(imagePath));
    const treated =
      animation !== null && still ? `${graded},${atmosphereFilter(animation.intensity)}` : graded;
    filters.push(`${treated}[${label}]`);
  };

  return { scenes, frame, nominalSeconds, sceneSeconds, transitions, motions, animation, fadeSeconds, buildScene };
};

export type SceneGraph = ReturnType<typeof prepareSceneGraph>;

/** A fresh `ffmpeg -y` argument list that numbers its inputs as they are added. */
export const createSceneGraphSink = (): SceneGraphSink & { readonly args: string[] } => {
  const args: string[] = ['-y'];
  let inputCount = 0;
  return {
    args,
    filters: [],
    addInput: (...inputArgs: string[]): number => {
      args.push(...inputArgs);
      inputCount += 1;
      return inputCount - 1;
    },
  };
};

/**
 * Joins the `[v0]…[vN]` pads already in `sink` with the scene transitions,
 * then sizes, lays the logo, mixes narration and music and encodes `videoPath`.
 */
export const finishSceneArgs = (
  sink: SceneGraphSink & { readonly args: string[] },
  graph: SceneGraph,
  params: SceneFilterParams,
): string[] => {
  const { args, filters } = sink;
  const addInput = (...inputArgs: string[]): number => sink.addInput(...inputArgs);
  const { musicPath = null, narrationPath, videoPath } = params;
  const musicVolume = params.musicVolume ?? MUSIC_VOLUME;
  const { frame, nominalSeconds, transitions, motions, animation, fadeSeconds } = graph;
  const narrationIndex = narrationPath === null ? -1 : addInput('-i', narrationPath);
  // Music loops until the video ends; -shortest cuts it there.
  const musicIndex = musicPath === null ? -1 : addInput('-stream_loop', '-1', '-i', musicPath);

  filters.push(
    ...joinSceneVideo(
      nominalSeconds,
      transitions,
      animation === null ? [] : motions,
      fadeSeconds,
      true,
    ),
  );
  const quality = params.quality ?? null;
  const size = outputSize(frame, quality);
  const sized = quality === null ? '' : `,${qualityFilter(quality, size.width, size.height)}`;
  const logo = params.logo ?? null;
  // Subtitles are not burned here: the final pass burns them above every layer.
  filters.push(`[vcat]null${sized}${logo === null ? '[vout]' : '[vsub]'}`);

  if (logo !== null) {
    const logoIndex = addInput('-loop', '1', '-i', logo.path);
    filters.push(
      ...logoOverlayFilters({ input: '[vsub]', output: '[vout]', logoIndex, brand: logo.brand, width: size.width }),
    );
  }
  const audio = sceneAudioGraph({ narrationIndex, musicIndex, musicVolume, ducking: params.ducking });
  filters.push(...audio.filters);
  const hasAudio = audio.hasAudio;

  args.push('-filter_complex', filters.join(';'), '-map', '[vout]', ...audio.mapArgs);
  args.push(...encoderArgs(quality));
  if (hasAudio) {
    args.push('-c:a', 'aac', '-b:a', '128k', '-shortest');
  }
  args.push('-movflags', '+faststart', videoPath);
  return args;
};

/**
 * One ffmpeg call: a still per scene, a short push-in, a fade between scenes,
 * logo on top. Subtitles go in a later pass (subtitle-final-pass).
 */
export const buildSceneFilterArgs = (params: SceneFilterParams): string[] => {
  const graph = prepareSceneGraph(params);
  const sink = createSceneGraphSink();
  graph.scenes.forEach((_, index) => graph.buildScene(index, sink, `v${index}`));
  return finishSceneArgs(sink, graph, params);
};
