import type { ReactNode } from 'react';
import type { Asset } from '@/modules/assets/api/assets.api';
import type { ScriptDraftTone } from '../../api/render-jobs.api';
import type { StagesProgress } from '../../api/styles.api';
import type { VideoFormatId } from '../../lib/videoFormats';
import type { VisualStyleChoice } from '../../lib/visualStyles';
import type { StudioStyle } from '../AngleStyleBar';
import type { RenderLookId } from '../LookPicker';
import type { NarrationVoiceId } from '../VoicePicker';
import type { AgentMessage } from '../../api/studio-projects.api';
import type { StudioScene } from '../../lib/studioScene';
import type { SceneActions } from '../../hooks/useScenesState';
import type { SceneSaveStatus } from '../../hooks/useScenesAutosave';
import type { SceneKind } from '../../lib/sceneKind';

/** Everything the project sections read and edit; StudioPage owns the state. */
export interface StudioSectionProps {
  projectId: string | null;
  progress: StagesProgress | null;
  isBusy: boolean;
  agentBusy: boolean;
  /** Topic composer (Investigación), already wired by StudioPage. */
  topicComposer: ReactNode;
  assets: Asset[];
  musicOptions: Asset[];
  scriptText: string;
  onScriptChange: (value: string) => void;
  /** `null` while the script is one block. */
  scenes: StudioScene[] | null;
  onSplitScenes: () => void;
  onMergeScenes: () => void;
  sceneActions: SceneActions;
  /** Autosave state of `scenes.json`. */
  sceneSaveStatus: SceneSaveStatus;
  onReferScene?: (index: number) => void;
  tone: ScriptDraftTone;
  onToneChange: (tone: ScriptDraftTone) => void;
  durationSeconds: number;
  onDurationChangeSeconds: (seconds: number) => void;
  canDraft: boolean;
  draftPending: boolean;
  onDraft: () => void;
  draftMeta: { wordCount: number; estimatedSeconds: number } | null;
  angleRequest: { topic: string; tone: ScriptDraftTone; durationSeconds: number; styleId: string };
  studioStyle: StudioStyle;
  onAnglePick: (hook: string) => void;
  onStyleRestore: (style: StudioStyle) => void;
  voiceEnabled: boolean;
  onVoiceEnabledChange: (enabled: boolean) => void;
  voiceId: NarrationVoiceId;
  onVoiceChange: (id: NarrationVoiceId) => void;
  narrationAssetId: number | null;
  onNarrationChange: (id: number | null) => void;
  onVoiceCompleted: (result: { messages: AgentMessage[] }) => Promise<void>;
  musicAssetId: number | null;
  onMusicChange: (id: number | null) => void;
  lookId: RenderLookId;
  onLookChange: (id: RenderLookId) => void;
  visualStyleId: VisualStyleChoice;
  /** The style card's `defaultSceneKinds`, for the scene planner. */
  sceneKinds?: readonly SceneKind[];
  onVisualStyleChange: (id: VisualStyleChoice) => void;
  formatId: VideoFormatId;
  onFormatChange: (id: VideoFormatId) => void;
  onBatchCreate: (line: string) => Promise<unknown>;
  hasFinishedVideo: boolean;
}
