import type { CreateRenderJobInput, RenderSceneInput } from '../api/render-jobs.api';
import type { RenderLookId } from '../components/LookPicker';
import type { NarrationVoiceId } from '../components/VoicePicker';
import { cleanSceneSpec } from './sceneKind';
import { filledScenes, type StudioScene } from './studioScene';
import { visualStyleField, type VisualStyleChoice } from './visualStyles';

/** One scene as the render job takes it: only the fields the engine reads. */
export function renderSceneOf(scene: StudioScene): RenderSceneInput {
  return {
    text: scene.text.trim(),
    backgroundId: scene.backgroundId ?? undefined,
    ...(scene.durationSeconds ? { durationSeconds: scene.durationSeconds } : {}),
    ...(scene.voicePauseMs !== undefined ? { voicePauseMs: scene.voicePauseMs } : {}),
    ...(scene.motion ? { motion: scene.motion } : {}),
    ...(scene.transition ? { transition: scene.transition } : {}),
    ...(scene.textPosition ? { textPosition: scene.textPosition } : {}),
    ...(scene.imagePrompt?.trim() ? { imagePrompt: scene.imagePrompt.trim() } : {}),
    ...(scene.action?.trim() ? { action: scene.action.trim() } : {}),
    ...(scene.kind && scene.kind !== 'still'
      ? { kind: scene.kind, spec: cleanSceneSpec(scene.kind, scene.spec) }
      : {}),
  };
}

/** Builds the POST /render-jobs body from studio composer state. */
export function buildRenderJobPayload(input: {
  templateId: string;
  lookId: RenderLookId;
  /** Absent or null: no visual style, the field is not sent. */
  visualStyleId?: VisualStyleChoice;
  scriptText: string;
  voiceEnabled: boolean;
  styleId: string;
  projectId?: string;
  /** Mixed audio workshop track: it replaces the voice, music and captions below. */
  audioTrackId?: string | null;
  narrationAssetId: number | null;
  voiceId: NarrationVoiceId;
  musicAssetId: number | null;
  /** `null` sends no storyboard: the backend splits the script. */
  scenes: readonly StudioScene[] | null;
}): CreateRenderJobInput {
  return {
    templateId: input.templateId,
    ...(input.lookId === 'plano' ? {} : { lookId: input.lookId }),
    ...visualStyleField(input.visualStyleId),
    scriptText: input.scriptText,
    voiceEnabled: input.voiceEnabled,
    styleId: input.styleId,
    ...(input.projectId ? { studioProjectId: input.projectId } : {}),
    ...(input.audioTrackId
      ? { audioTrackId: input.audioTrackId }
      : input.voiceEnabled
      ? input.narrationAssetId !== null
        ? { narrationAssetId: input.narrationAssetId }
        : { voiceId: input.voiceId }
      : {}),
    musicAssetId: input.audioTrackId ? undefined : (input.musicAssetId ?? undefined),
    scenes: input.scenes === null ? undefined : filledScenes(input.scenes).map(renderSceneOf),
  };
}
