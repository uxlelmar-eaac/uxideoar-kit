import { buildRenderJobPayload } from '../lib/build-render-job-payload';
import type { RenderLookId } from './LookPicker';
import type { NarrationVoiceId } from './VoicePicker';
import type { VisualStyleChoice } from '../lib/visualStyles';

/** Builds the render payload for a one-line batch job ("Varios videos a la vez"). */
export function batchLinePayload(input: {
  templateId: string;
  lookId: RenderLookId;
  visualStyleId?: VisualStyleChoice;
  line: string;
  voiceEnabled: boolean;
  styleId: string;
  projectId?: string;
  narrationAssetId: number | null;
  voiceId: NarrationVoiceId;
  musicAssetId: number | null;
}) {
  return buildRenderJobPayload({
    templateId: input.templateId,
    lookId: input.lookId,
    visualStyleId: input.visualStyleId,
    scriptText: input.line,
    voiceEnabled: input.voiceEnabled,
    styleId: input.styleId,
    projectId: input.projectId,
    narrationAssetId: input.narrationAssetId,
    voiceId: input.voiceId,
    musicAssetId: input.musicAssetId,
    scenes: null,
  });
}
