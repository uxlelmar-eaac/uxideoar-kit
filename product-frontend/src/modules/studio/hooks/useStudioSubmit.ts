'use client';

import { useState } from 'react';
import type { ScriptDraftTone } from '../api/render-jobs.api';
import {
  useCreateRenderJobMutation,
  useScriptDraftMutation,
} from './useRenderJobs';
import { buildRenderJobPayload } from '../lib/build-render-job-payload';
import { visualStyleField, type VisualStyleChoice } from '../lib/visualStyles';
import { extractUrls } from '../lib/extract-urls';
import { isUrlBatch } from '../lib/urlBatchTopics';
import { persistStudioScriptArtifacts } from '../lib/persistStudioScriptArtifacts';
import {
  filledScenes,
  sceneFromStored,
  sceneToStored,
  scenesFromScript,
  scenesToScript,
  type StudioScene,
} from '../lib/studioScene';
import type { RenderLookId } from '../components/LookPicker';
import type { NarrationVoiceId } from '../components/VoicePicker';
import {
  buildProjectStoryboard,
  type SceneImagesNotice,
  type StudioProject,
} from '../api/studio-projects.api';
import type { StudioComposerNotice } from '../components/StudioNotice';
import { studioSubmitLabel } from '../lib/studioPageBusy';
import { ApiError } from '@/common/api/ApiError';
import type { SceneKind } from '../lib/sceneKind';

type EnsureProject = (
  title: string,
  brief?: string,
  cardTitle?: string,
) => Promise<StudioProject>;

type RunResearch = (
  projectId: string,
  content: string,
) => Promise<{ markdown: string }>;

/** Same cap as the backend `MAX_RESEARCH_LENGTH`. */
const RESEARCH_BUDGET = 12_000;
const MAX_TOPIC_LENGTH = 400;

const needsAiConnection = (error: unknown): boolean =>
  error instanceof ApiError &&
  typeof error.details === 'object' &&
  error.details !== null &&
  (error.details as { code?: unknown }).code === 'ai_connection_required';

/** Draft-from-topic and one-click submit → research (when needed) → render job. */
export function useStudioSubmit(opts: {
  styleId: string;
  templateId: string;
  lookId: RenderLookId;
  visualStyleId?: VisualStyleChoice;
  voiceEnabled: boolean;
  narrationAssetId: number | null;
  voiceId: NarrationVoiceId;
  musicAssetId: number | null;
  tone: ScriptDraftTone;
  durationSeconds: number;
  topic: string;
  scriptText: string;
  scenes: StudioScene[] | null;
  ensureProject: EnsureProject;
  runResearch: RunResearch;
  refreshAvance: (projectId: string) => Promise<void>;
  setScriptText: (text: string) => void;
  setScenes: (scenes: StudioScene[] | null) => void;
  setJobId: (id: string) => void;
  cardTitle?: string;
  /** The style card's `defaultSceneKinds`, for the scene planner. */
  sceneKinds?: readonly SceneKind[];
  /** True when the style card has research.md or brief.md stages. */
  needsResearch?: boolean;
  /** Research chosen in Guion (another project or an upload); skips a new research. */
  researchMarkdown?: string | null;
  /** 2+ URLs → N projects via agent (lote), instead of one render job. */
  onUrlBatch?: (content: string) => Promise<void>;
}) {
  const createJob = useCreateRenderJobMutation();
  const draft = useScriptDraftMutation();
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [researching, setResearching] = useState(false);
  const [illustrating, setIllustrating] = useState(false);
  const [notice, setNotice] = useState<StudioComposerNotice | null>(null);

  const noteImages = (code: SceneImagesNotice) =>
    setNotice((previous) =>
      previous?.kind === 'script_fallback'
        ? { ...previous, images: code }
        : { kind: 'scene_images', code },
    );

  const failWith = (error: unknown, fallback: string) => {
    if (needsAiConnection(error)) setNotice({ kind: 'connect_ai' });
    setSubmitError(error instanceof Error ? error.message : fallback);
  };

  /**
   * Scenes the user did not paint get a generated still; painted ones keep
   * theirs. A failure here never blocks the render: the video keeps the style
   * background instead.
   */
  const illustrateScenes = async (
    projectId: string,
    scenes: StudioScene[] | null,
    scriptText: string,
  ): Promise<StudioScene[] | null> => {
    if (scenes !== null && scenes.every((scene) => scene.backgroundId !== null)) {
      return null;
    }
    setIllustrating(true);
    try {
      const board = await buildProjectStoryboard(projectId, {
        ...(scenes ? { scenes: scenes.map(sceneToStored) } : { scriptText }),
        mode: 'missing',
        ...visualStyleField(opts.visualStyleId),
        ...(opts.sceneKinds?.length ? { sceneKinds: opts.sceneKinds } : {}),
      });
      if (!Array.isArray(board?.scenes) || board.scenes.length === 0) return null;
      if (board.notice) noteImages(board.notice);
      const next = board.scenes.map(sceneFromStored);
      opts.setScenes(next);
      return next;
    } catch {
      noteImages('some_images_failed');
      return null;
    } finally {
      setIllustrating(false);
    }
  };

  const trimmedScript = (opts.scriptText ?? '').trim();
  const filled = filledScenes(opts.scenes);
  const hasReadyScript =
    opts.scenes === null ? trimmedScript.length > 0 : filled.length > 0;

  const chosenResearch = opts.researchMarkdown?.trim() ?? '';
  const shouldResearch = (topic: string) =>
    !chosenResearch && (Boolean(opts.needsResearch) || extractUrls(topic).length > 0);

  /** The chosen research wins; otherwise research here when the card or the URLs ask for it. */
  const ensureResearch = async (projectId: string, topic: string): Promise<string | undefined> => {
    if (chosenResearch) return chosenResearch.slice(0, RESEARCH_BUDGET);
    if (!shouldResearch(topic)) return undefined;
    setResearching(true);
    try {
      const result = await opts.runResearch(projectId, topic);
      return result?.markdown?.trim().slice(0, RESEARCH_BUDGET) || undefined;
    } finally {
      setResearching(false);
    }
  };

  const requestDraft = async (projectId: string, topic: string) => {
    const research = await ensureResearch(projectId, topic);
    return draft.mutateAsync({
      topic: topic.slice(0, MAX_TOPIC_LENGTH) || opts.cardTitle || 'Video',
      tone: opts.tone,
      durationSeconds: opts.durationSeconds,
      styleId: opts.styleId,
      projectId,
      ...(research ? { research } : {}),
    });
  };

  const handleDraft = async () => {
    setSubmitError(null);
    setNotice(null);
    try {
      const topic = opts.topic.trim();
      const active = await opts.ensureProject(
        topic || opts.cardTitle || 'Video',
        topic || undefined,
        opts.cardTitle,
      );
      const result = await requestDraft(active.id, topic);
      if (result.notice === 'subscription_fallback') setNotice({ kind: 'script_fallback' });
      opts.setScriptText(result.scriptText);
      opts.setScenes(null);
      // The old scenes.json would come back on reload and the video would narrate the old script.
      await persistStudioScriptArtifacts(active.id, {
        scriptText: result.scriptText,
        scenes: scenesFromScript(result.scriptText),
      });
      await opts.refreshAvance(active.id);
    } catch (error) {
      failWith(error, 'No se pudo generar el guion.');
    }
  };

  const handleSubmit = async () => {
    setSubmitError(null);
    setNotice(null);
    try {
      const topic = opts.topic.trim();
      if (isUrlBatch(topic) && opts.onUrlBatch) {
        await opts.onUrlBatch(topic);
        return;
      }
      const active = await opts.ensureProject(
        topic || opts.cardTitle || 'Video',
        topic || undefined,
        opts.cardTitle,
      );
      let scriptForJob = opts.scenes === null ? trimmedScript : scenesToScript(filled);
      let useScenes = hasReadyScript && opts.scenes !== null;
      if (!hasReadyScript) {
        const result = await requestDraft(active.id, topic);
        if (result.notice === 'subscription_fallback') setNotice({ kind: 'script_fallback' });
        scriptForJob = result.scriptText;
        opts.setScriptText(result.scriptText);
        opts.setScenes(null);
        useScenes = false;
      } else if (shouldResearch(topic)) {
        await ensureResearch(active.id, topic);
      }
      await persistStudioScriptArtifacts(active.id, {
        scriptText: scriptForJob,
        scenes: useScenes ? opts.scenes : null,
      });
      let scenesForJob: StudioScene[] = useScenes ? filled : [];
      const illustrated = await illustrateScenes(
        active.id,
        useScenes ? filled : null,
        scriptForJob,
      );
      if (illustrated) {
        scenesForJob = illustrated;
        useScenes = true;
      }
      const payload = buildRenderJobPayload({
        templateId: opts.templateId,
        lookId: opts.lookId,
        visualStyleId: opts.visualStyleId,
        scriptText: scriptForJob,
        voiceEnabled: opts.voiceEnabled,
        styleId: opts.styleId,
        projectId: active.id,
        audioTrackId: active.audioTrackId,
        narrationAssetId: opts.narrationAssetId,
        voiceId: opts.voiceId,
        musicAssetId: opts.musicAssetId,
        scenes: useScenes ? scenesForJob : null,
      });
      const created = await createJob.mutateAsync(payload);
      opts.setJobId(created.id);
      await opts.refreshAvance(active.id);
    } catch (error) {
      failWith(error, 'No se pudo crear el trabajo.');
    }
  };

  return {
    createJob,
    draft,
    notice,
    /** Research or scene images in flight: the composer stays busy. */
    preparing: researching || illustrating,
    submitLabel: studioSubmitLabel({
      researching,
      illustrating,
      draftPending: draft.isPending,
      createPending: createJob.isPending,
    }),
    submitError,
    setSubmitError,
    handleDraft,
    handleSubmit,
    hasReadyScript,
    trimmedScript,
    researching,
  };
}
