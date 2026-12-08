import { httpClient } from '@/common/api/HttpClient';
import type { ScriptDraftTone } from './render-jobs.api';
import type { SceneKind } from '../lib/sceneKind';

export type StylePhase = 'idea' | 'script' | 'sound' | 'video' | 'delivery';

export type StyleLookId = 'plano' | 'barra' | 'fijo' | 'mono' | 'calido';

export interface StyleStage {
  name: string;
  readyKey: string;
  phase: StylePhase;
  waitHint?: string;
  copyable?: boolean;
}

export interface StyleDefaults {
  preferredFormatId: string;
  defaultTone: ScriptDraftTone;
  defaultLookId: StyleLookId;
  voiceRecommended: boolean;
  templateHint?: string;
  /** Visual style suggested for new videos of this card. */
  defaultVisualStyleId?: string;
  /** Scene kinds the planner may give scenes of this card in a rich render. */
  defaultSceneKinds?: SceneKind[];
}

export interface StyleCard {
  id: string;
  title: string;
  description: string;
  skill: string;
  icon: string;
  stages?: StyleStage[];
  voice?: false | { ownLabel: string };
  batch?: { prefix: string };
  owned?: boolean;
  defaults: StyleDefaults;
  scriptSystemExtra: string;
}

export type StageStatus =
  | 'pending'
  | 'running'
  | 'waiting'
  | 'done'
  | 'skipped';

export interface StageJobSnapshot {
  id: string;
  status: string;
  progress: number;
  stage: string;
}

export interface StageProgress extends StyleStage {
  done: boolean;
  status: StageStatus;
  job: StageJobSnapshot | null;
}

export interface StagesProgress {
  stages: StageProgress[];
  current: number;
  finished: boolean;
  activeWait: string | null;
  hasActiveJob: boolean;
}

export const listStyleCards = (): Promise<StyleCard[]> =>
  httpClient.get<StyleCard[]>('/styles/cards');

export const getStyleCard = (id: string): Promise<StyleCard> =>
  httpClient.get<StyleCard>(`/styles/cards/${id}`);

export const getStyleSkill = (
  id: string,
): Promise<{ id: string; markdown: string }> =>
  httpClient.get<{ id: string; markdown: string }>(`/styles/cards/${id}/skill`);

export const createUserStyle = (input: {
  card: Record<string, unknown>;
  skillMarkdown: string;
}): Promise<StyleCard> => httpClient.post<StyleCard>('/styles/user', input);

export const cloneUserStyle = (
  baseId: string,
  input: { newId: string; title?: string; description?: string },
): Promise<StyleCard> =>
  httpClient.post<StyleCard>(`/styles/user/${baseId}/clone`, input);

export const deleteUserStyle = (id: string): Promise<{ ok: true }> =>
  httpClient.delete<{ ok: true }>(`/styles/user/${id}`);
