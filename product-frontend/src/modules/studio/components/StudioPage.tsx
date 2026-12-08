'use client';

import { useEffect, useMemo, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import type { ScriptDraftTone } from '../api/render-jobs.api';
import type { StyleCard } from '../api/styles.api';
import { useRenderJobQuery } from '../hooks/useRenderJobs';
import { useRenderJobLiveProgress } from '../hooks/useRenderJobLiveProgress';
import { FALLBACK_CARDS, styleCardToVideoStyle, useStyleCards } from '../hooks/useStyleCards';
import { useStudioProjectSession } from '../hooks/useStudioProjectSession';
import { useStudioSubmit } from '../hooks/useStudioSubmit';
import { useAssetsQuery } from '@/modules/assets/hooks/useAssets';
import { useOpenStudioProject } from '../lib/hydrateStudioFromProject';
import { DEFAULT_FORMAT_ID, getVideoFormat, type VideoFormatId } from '../lib/videoFormats';
import { DEFAULT_STYLE_ID, getVideoStyle, type VideoStyleId } from '../lib/videoStyles';
import { useStudioSceneChatReference } from '../hooks/useStudioSceneChatReference';
import { studioComposerError, studioPageGates } from '../lib/studioPageBusy';
import { nextStudioSection, visibleStudioSections } from '../lib/studioSections';
import { PROJECT_RESEARCH, researchMarkdownOf, type ResearchSource } from '../lib/researchSource';
import { sceneEditHandlers } from '../lib/sceneEditHandlers';
import { useScenesState } from '../hooks/useScenesState';
import { useScenesAutosave } from '../hooks/useScenesAutosave';
import { useStudioSectionParam } from '../hooks/useStudioSectionParam';
import { visualStyleChoiceOf, type VisualStyleChoice } from '../lib/visualStyles';
import type { RenderLookId } from './LookPicker';
import PromptComposer from './PromptComposer';
import StudioNotice from './StudioNotice';
import StudioProjectView from './StudioProjectView';
import StudioSectionBody from './sections/StudioSectionBody';
import { batchLinePayload } from './batchLinePayload';
import type { NarrationVoiceId } from './VoicePicker';
import { useCreativeDefaults } from '@/modules/creative/hooks/useCreativeDefaults';

const initialStyle = getVideoStyle(DEFAULT_STYLE_ID);

/** `?auto=1` runs the pipeline once; drop it so a reload does not start it again. */
function dropAutoStartParam(): void {
  const url = new URL(window.location.href);
  if (!url.searchParams.has('auto')) return;
  url.searchParams.delete('auto');
  window.history.replaceState(window.history.state, '', `${url.pathname}${url.search}${url.hash}`);
}

/**
 * Project page of the studio: owns the project state and lays it out by stages.
 * `projectId` comes from the route; `autoStart` runs the whole pipeline once on arrival.
 */
export default function StudioPage({
  projectId: routedProjectId = null,
  autoStart = false,
}: {
  projectId?: string | null;
  autoStart?: boolean;
}) {
  const queryClient = useQueryClient();
  const cardsQuery = useStyleCards();
  const cards =
    Array.isArray(cardsQuery.data) && cardsQuery.data.length > 0 ? cardsQuery.data : FALLBACK_CARDS;
  const [scriptText, setScriptText] = useState('');
  const [styleId, setStyleId] = useState<string>(DEFAULT_STYLE_ID);
  const [formatId, setFormatId] = useState<VideoFormatId>(
    initialStyle.preferredFormatId ?? DEFAULT_FORMAT_ID,
  );
  const [lookId, setLookId] = useState<RenderLookId>(initialStyle.defaultLookId);
  const [visualStyleId, setVisualStyleId] = useState<VisualStyleChoice>(null);
  const [voiceEnabled, setVoiceEnabled] = useState(initialStyle.voiceRecommended);
  const [voiceId, setVoiceId] = useState<NarrationVoiceId>('es-MX-JorgeNeural');
  const [narrationAssetId, setNarrationAssetId] = useState<number | null>(null);
  const [jobId, setJobId] = useState<string | null>(null);
  const [topic, setTopic] = useState('');
  const [tone, setTone] = useState<ScriptDraftTone>(initialStyle.defaultTone);
  const [durationSeconds, setDurationSeconds] = useState(45);
  const { scenes, actions: sceneActions } = useScenesState();
  const setScenes = sceneActions.replace;
  const [musicAssetId, setMusicAssetId] = useState<number | null>(null);
  const [attachError, setAttachError] = useState<string | null>(null);
  const [isAutoStartPending, setAutoStartPending] = useState(false);
  const [researchSource, setResearchSource] = useState<ResearchSource>(PROJECT_RESEARCH);

  const assets = useAssetsQuery();
  const session = useStudioProjectSession(styleId, formatId);
  const sceneChat = useStudioSceneChatReference(scenes);
  const job = useRenderJobQuery(jobId);
  const { liveProgress, isWorking } = useRenderJobLiveProgress(jobId, job.data);
  const effectiveTemplateId = getVideoFormat(formatId).templateId;
  const [sectionId, selectSection] = useStudioSectionParam(session.progress);

  useOpenStudioProject(
    routedProjectId,
    session.openProject,
    { setStyleId, setFormatId, setScriptText, setScenes, setJobId, setTopic },
    () => {
      if (autoStart) setAutoStartPending(true);
    },
  );

  const projectId = session.project?.id ?? null;
  useCreativeDefaults(projectId, { setDurationSeconds, setVoiceId });
  const refreshProgress = session.refreshProgress;
  const terminalStatus = liveProgress?.status ?? job.data?.status ?? null;
  useEffect(() => {
    if (!projectId || !terminalStatus) return;
    if (terminalStatus !== 'SUCCEEDED' && terminalStatus !== 'FAILED' && terminalStatus !== 'CANCELLED') {
      return;
    }
    void refreshProgress(projectId);
  }, [projectId, terminalStatus, refreshProgress]);

  const selectedCard: StyleCard | undefined = useMemo(
    () => cards.find((card) => card.id === styleId) ?? cards[0],
    [cards, styleId],
  );
  const selectedStyle = selectedCard
    ? styleCardToVideoStyle(selectedCard)
    : getVideoStyle(styleId as VideoStyleId);
  const isMetaCard = selectedCard?.id === 'nuevo-estilo';
  const needsResearch = Boolean(
    selectedCard?.stages?.some(
      (stage) => stage.readyKey === 'research.md' || stage.readyKey === 'brief.md',
    ),
  );

  // A style picked on the start page brings its defaults; a reopened project keeps them too.
  useEffect(() => {
    if (!selectedCard) return;
    setTone(selectedCard.defaults.defaultTone);
    setLookId(selectedCard.defaults.defaultLookId as RenderLookId);
    setVisualStyleId(visualStyleChoiceOf(selectedCard.defaults.defaultVisualStyleId));
    setVoiceEnabled(selectedCard.defaults.voiceRecommended);
  }, [selectedCard]);

  const submit = useStudioSubmit({
    styleId,
    templateId: effectiveTemplateId,
    lookId,
    visualStyleId,
    voiceEnabled,
    narrationAssetId,
    voiceId,
    musicAssetId,
    tone,
    durationSeconds,
    topic,
    scriptText,
    scenes,
    ensureProject: session.ensureProject,
    runResearch: session.runResearch,
    refreshAvance: session.refreshProgress,
    setScriptText,
    setScenes,
    setJobId,
    cardTitle: selectedCard?.title,
    sceneKinds: selectedCard?.defaults.defaultSceneKinds,
    needsResearch,
    researchMarkdown: researchMarkdownOf(researchSource),
    onUrlBatch: (content) => session.sendAgentMessage(content, selectedCard, setJobId),
  });

  const sceneEdits = sceneEditHandlers({
    trimmedScript: submit.trimmedScript,
    scenes,
    actions: sceneActions,
    setScriptText,
  });
  const sceneSaveStatus = useScenesAutosave({
    projectId,
    scenes,
    paused: session.agentBusy || submit.preparing || submit.createJob.isPending,
  });
  const { isBusy, canSubmit, canDraft } = studioPageGates({
    createPending: submit.createJob.isPending,
    draftPending: submit.draft.isPending,
    researching: submit.preparing,
    agentBusy: session.agentBusy,
    hasReadyScript: submit.hasReadyScript,
    topicReady: topic.trim().length >= 3,
    isMetaCard: !!isMetaCard,
  });

  // Runs after the render that carries the hydrated topic, so the pipeline sees it.
  useEffect(() => {
    if (!isAutoStartPending || !session.project) return;
    setAutoStartPending(false);
    dropAutoStartParam();
    if (isMetaCard) {
      if (topic.trim()) void session.sendAgentMessage(topic, selectedCard, setJobId);
      return;
    }
    if (canSubmit) void submit.handleSubmit();
  }, [isAutoStartPending, session, isMetaCard, topic, selectedCard, canSubmit, submit]);

  const assetList = Array.isArray(assets.data) ? assets.data : [];
  const musicOptions = assetList.filter(
    (asset) => asset.kind === 'AUDIO' || asset.mimeType.startsWith('audio/'),
  );
  const errorMessage = studioComposerError({
    attachError,
    submitError: submit.submitError,
    sessionError: session.sessionError,
    createError: submit.createJob.isError ? submit.createJob.error.message : null,
    draftError: submit.draft.isError && !submit.submitError ? submit.draft.error.message : null,
  });
  const footerMessage = submit.notice ? (
    <StudioNotice notice={submit.notice} projectId={projectId} />
  ) : errorMessage ? (
    <p role="alert">{errorMessage}</p>
  ) : null;
  const studioStyle = {
    styleId,
    formatId,
    templateId: effectiveTemplateId,
    tone,
    lookId,
    visualStyleId,
    musicAssetId,
  };
  const topicComposer = (
    <PromptComposer
      canSubmit={canSubmit}
      errorMessage={null}
      isBusy={isBusy}
      onAttachError={setAttachError}
      onAudioAttached={(assetId) => {
        setAttachError(null);
        setNarrationAssetId(assetId);
        setVoiceEnabled(true);
        void queryClient.invalidateQueries({ queryKey: ['assets'] });
      }}
      onSubmit={submit.handleSubmit}
      onTopicChange={(next) => {
        setAttachError(null);
        setTopic(next);
      }}
      projectId={projectId}
      showSubmit={false}
      style={selectedStyle}
      submitLabel={submit.submitLabel}
      topic={topic}
    />
  );

  return (
    <StudioProjectView
      activeSectionId={sectionId}
      agentBusy={session.agentBusy}
      canSubmit={canSubmit}
      chatReference={sceneChat.chatReference}
      footerMessage={footerMessage}
      isBusy={isBusy}
      isMetaCard={!!isMetaCard}
      isWorking={isWorking}
      job={job.data}
      jobId={jobId}
      liveProgress={liveProgress}
      messages={session.messages}
      nextSection={nextStudioSection(sectionId, session.progress)}
      onAgentSend={(content) => session.sendAgentMessage(content, selectedCard, setJobId)}
      onClearChatReference={sceneChat.clearChatReference}
      onJobRetried={setJobId}
      onSelectSection={selectSection}
      onSubmit={submit.handleSubmit}
      progress={session.progress}
      project={session.project}
      sections={visibleStudioSections(session.progress)}
      styleName={selectedCard?.title ?? selectedStyle.name}
      submitLabel={submit.submitLabel}
      sectionBody={
        <StudioSectionBody
          agentBusy={session.agentBusy}
          angleRequest={{ topic: topic.trim(), tone, durationSeconds, styleId }}
          assets={assetList}
          canDraft={canDraft}
          draftMeta={
            submit.draft.isSuccess && !submit.draft.isError
              ? { wordCount: submit.draft.data.wordCount, estimatedSeconds: submit.draft.data.estimatedSeconds }
              : null
          }
          draftPending={submit.draft.isPending}
          durationSeconds={durationSeconds}
          formatId={formatId}
          hasFinishedVideo={job.data?.status === 'SUCCEEDED' || Boolean(session.progress?.finished && jobId)}
          isBusy={isBusy}
          lookId={lookId}
          musicAssetId={musicAssetId}
          musicOptions={musicOptions}
          narrationAssetId={narrationAssetId}
          onAnglePick={setScriptText}
          onBatchCreate={(line) =>
            submit.createJob.mutateAsync(
              batchLinePayload({
                templateId: effectiveTemplateId,
                lookId,
                visualStyleId,
                line,
                voiceEnabled,
                styleId,
                projectId: session.project?.id,
                narrationAssetId,
                voiceId,
                musicAssetId,
              }),
            )
          }
          onDraft={submit.handleDraft}
          onDurationChangeSeconds={setDurationSeconds}
          onFormatChange={setFormatId}
          onLookChange={setLookId}
          onVisualStyleChange={setVisualStyleId}
          onMusicChange={setMusicAssetId}
          onNarrationChange={setNarrationAssetId}
          onReferScene={sceneChat.referScene}
          onScriptChange={setScriptText}
          {...sceneEdits}
          onOpenSection={selectSection}
          onResearchSourceChange={setResearchSource}
          researchSource={researchSource}
          onStyleRestore={(stored) => {
            setFormatId(stored.formatId as VideoFormatId);
            setTone(stored.tone);
            setLookId(stored.lookId);
            setVisualStyleId(visualStyleChoiceOf(stored.visualStyleId));
            setMusicAssetId(stored.musicAssetId);
          }}
          onToneChange={setTone}
          onVoiceChange={setVoiceId}
          onVoiceCompleted={async ({ messages: next }) => {
            await session.ingestAgentMessages(next);
          }}
          onVoiceEnabledChange={setVoiceEnabled}
          progress={session.progress}
          projectId={projectId}
          scenes={scenes}
          sceneSaveStatus={sceneSaveStatus}
          scriptText={scriptText}
          sectionId={sectionId}
          studioStyle={studioStyle}
          tone={tone}
          topicComposer={topicComposer}
          voiceEnabled={voiceEnabled}
          visualStyleId={visualStyleId}
          sceneKinds={selectedCard?.defaults.defaultSceneKinds}
          voiceId={voiceId}
        />
      }
    />
  );
}
