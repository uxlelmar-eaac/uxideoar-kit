/**
 * Domain contract of a render job: what the system asks a render worker to do
 * and what it gets back. It says nothing about how the render is produced, so
 * the engine can change without touching the rest of the domain.
 */

/** Lifecycle of one render job. Terminal statuses are `SUCCEEDED` and `CANCELLED`. */
export const RENDER_JOB_STATUS = {
  QUEUED: 'QUEUED',
  RUNNING: 'RUNNING',
  SUCCEEDED: 'SUCCEEDED',
  FAILED: 'FAILED',
  CANCELLED: 'CANCELLED',
} as const;

export type RenderJobStatus =
  (typeof RENDER_JOB_STATUS)[keyof typeof RENDER_JOB_STATUS];

/** Kinds of file a render produces. `VIDEO` is the deliverable, the rest are supporting. */
export const RENDER_ARTIFACT_KIND = {
  VIDEO: 'VIDEO',
  THUMBNAIL: 'THUMBNAIL',
  MANIFEST: 'MANIFEST',
  SUBTITLES: 'SUBTITLES',
  /** Clean video without subtitles or layers: the final subtitle pass starts from it. */
  VIDEO_BASE: 'VIDEO_BASE',
} as const;

export type RenderArtifactKind =
  (typeof RENDER_ARTIFACT_KIND)[keyof typeof RENDER_ARTIFACT_KIND];

/** Voices the panel may ask for. Anything else falls back to the deployment voice. */
export const NARRATION_VOICE_IDS = [
  'es-MX-DaliaNeural',
  'es-MX-JorgeNeural',
  'es-ES-ElviraNeural',
  'es-ES-AlvaroNeural',
] as const;

export type NarrationVoiceId = (typeof NARRATION_VOICE_IDS)[number];

/** Unknown ids never reach the TTS binary. */
export const narrationVoiceOrDefault = (
  requested: string | null | undefined,
  fallback: string,
): string =>
  requested && (NARRATION_VOICE_IDS as readonly string[]).includes(requested)
    ? requested
    : fallback;

/** Picture treatments the panel may ask for. Anything else is the plain look. */
export const RENDER_LOOK_IDS = [
  'plano',
  'barra',
  'fijo',
  'mono',
  'calido',
] as const;

export type RenderLookId = (typeof RENDER_LOOK_IDS)[number];

/** Unknown ids never reach the filter graph. */
export const renderLookOrDefault = (
  requested: string | null | undefined,
): RenderLookId =>
  requested && (RENDER_LOOK_IDS as readonly string[]).includes(requested)
    ? (requested as RenderLookId)
    : 'plano';

/** One file produced by a render, addressed relative to the job workspace. */
export interface RenderArtifact {
  readonly kind: RenderArtifactKind;
  readonly relativePath: string;
  readonly byteSize: number;
  readonly checksumSha256: string;
}

/** What the operator asked to render: a script rendered with a named template. */
export interface RenderJobSource {
  readonly templateId: string;
  readonly scriptText: string;
  readonly voiceEnabled: boolean;
  /** Chosen edge-tts voice. Null keeps the deployment voice. */
  readonly voiceId?: string | null;
  /** Biblioteca: música de fondo del video, si se eligió. */
  readonly musicAssetId: number | null;
  /** Audio de la biblioteca usado como narración. Nulo = sintetizar o callar. */
  readonly narrationAssetId?: number | null;
  /** Picture treatment. Null keeps the plain look. */
  readonly lookId?: string | null;
  /** Visual style (`visual-style.ts`). Null keeps the look's own colour. */
  readonly visualStyleId?: string | null;
  /** Voice and music workshop track that gave the narration and the background. */
  readonly audioTrackId?: string | null;
  /** Background level. Null keeps the default; a workshop track brings its own mix (1). */
  readonly musicVolume?: number | null;
  /** Lower the background while the voice speaks. Null means yes. */
  readonly ducking?: boolean | null;
  /** Word timings on the narration; subtitles follow them instead of the scenes. */
  readonly captions?: readonly RenderCaptionWord[] | null;
  /** Export height, frame rate and weight. Null keeps the template frame at 30 fps. */
  readonly quality?: RenderQuality | null;
  /** Resolved subtitle styles and ranges (v1 caption styles are converted when read). */
  readonly captionStyle?: RenderSubtitles | null;
  /** Logo watermark, intro and outro. */
  readonly brand?: RenderBrand | null;
  /** Cover frame, library image and title. Null takes the opening card. */
  readonly cover?: RenderCover | null;
  /** Stretch of the video delivered (a cut). Null delivers it whole. */
  readonly clipRange?: ClipRange | null;
  /** How scene stills move (local FFmpeg or AI clips). Null keeps the classic push-in. */
  readonly animation?: SceneAnimation | null;
}

import type {
  ClipRange,
  RenderBrand,
  RenderCover,
  RenderQuality,
} from './render-finish';
import type { RenderSubtitles } from './render-subtitles';
import type { SceneAnimation } from './scene-animation';

export interface RenderCaptionWord {
  readonly text: string;
  readonly startMs: number;
  readonly endMs: number;
  /** Last word of a cue the user edited. */
  readonly cueEnd?: boolean;
}

/** A render request and its outcome, in the state the domain understands. */
import type { RenderScene } from './render-storyboard';

export interface RenderJob {
  readonly id: string;
  readonly organizationId: string | null;
  /** Dueño del trabajo; solo el ROOT ve los de los demás. */
  readonly ownerId: number | null;
  readonly status: RenderJobStatus;
  readonly source: RenderJobSource;
  /** Thematic style card (skill); null on legacy jobs. */
  readonly styleId: string | null;
  /** Studio project that enqueued the render, when applicable. */
  readonly studioProjectId: string | null;
  /** Workshop video that enqueued the render, when applicable. */
  readonly videoId?: string | null;
  /** Cut of that video; null renders the whole video. */
  readonly cutId?: string | null;
  /** Escenas del guion; `null` cuando el cliente no las envió. */
  readonly scenes: readonly RenderScene[] | null;
  readonly artifacts: readonly RenderArtifact[];
  readonly failureReason: string | null;
  /** Avance del render, de 0 a 100. */
  readonly progress: number;
  /** Etapa en curso, para mostrarla tal cual al usuario. */
  readonly stage: string;
  readonly createdAt: string;
  readonly updatedAt: string;
}

/** Bounds that keep a single job from monopolising the worker. */
export const RENDER_JOB_LIMITS = {
  MAX_SCRIPT_CHARACTERS: 20_000,
  MAX_FAILURE_REASON_CHARACTERS: 500,
} as const;
