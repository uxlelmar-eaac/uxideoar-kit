'use client';

import { useCallback, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import {
  batchStudioProjectsFromUrls,
  chatStudioProject,
  createStudioProject,
  getProjectStages,
  getStudioProject,
  listProjectMessages,
  researchStudioProject,
  type AgentMessage,
  type StudioProject,
} from '../api/studio-projects.api';
import type { StagesProgress, StyleCard } from '../api/styles.api';
import {
  hydrateComposerFromProject,
  syncStudioProjectIdInUrl,
  type OpenedStudioProject,
} from '../lib/hydrateStudioFromProject';
import { projectTitleFromBrief } from '../lib/projectTitle';
import { isUrlBatch } from '../lib/urlBatchTopics';
import { studioProjectsQueryKey } from './useStudioProjectsQuery';
import { useStudioStagesLive } from './useStudioStagesLive';

export type { OpenedStudioProject };

/** Owns studio project + agent thread state for a selected style card. */
export function useStudioProjectSession(styleId: string, formatId: string) {
  const queryClient = useQueryClient();
  const [project, setProject] = useState<StudioProject | null>(null);
  const [progressSnapshot, setProgressSnapshot] =
    useState<StagesProgress | null>(null);
  const [messages, setMessages] = useState<AgentMessage[]>([]);
  const [agentBusy, setAgentBusy] = useState(false);
  const [sessionError, setSessionError] = useState<string | null>(null);

  const progress = useStudioStagesLive(project?.id ?? null, progressSnapshot);

  const resetSession = () => {
    setProject(null);
    setProgressSnapshot(null);
    setMessages([]);
    setSessionError(null);
    syncStudioProjectIdInUrl(null);
  };

  const refreshProgress = useCallback(async (projectId: string) => {
    setProgressSnapshot(await getProjectStages(projectId));
  }, []);

  const ensureProject = async (
    title: string,
    brief?: string,
    cardTitle?: string,
  ) => {
    if (project && project.styleId === styleId) {
      syncStudioProjectIdInUrl(project.id);
      return project;
    }
    const created = await createStudioProject({
      styleId,
      title: projectTitleFromBrief(title) || cardTitle || 'Video',
      formatId,
      brief,
    });
    setProject(created);
    setProgressSnapshot(await getProjectStages(created.id));
    setMessages(await listProjectMessages(created.id));
    syncStudioProjectIdInUrl(created.id);
    await queryClient.invalidateQueries({ queryKey: studioProjectsQueryKey });
    return created;
  };

  const openProject = useCallback(
    async (projectId: string): Promise<OpenedStudioProject | null> => {
      if (project?.id === projectId) {
        return null;
      }
      setSessionError(null);
      try {
        const detail = await getStudioProject(projectId);
        const [msgs, composer] = await Promise.all([
          listProjectMessages(projectId),
          hydrateComposerFromProject(detail),
        ]);
        setProject(detail.project);
        setProgressSnapshot(detail.progress);
        setMessages(msgs);
        syncStudioProjectIdInUrl(detail.project.id);
        return { project: detail.project, composer };
      } catch (error) {
        setSessionError(
          error instanceof Error
            ? error.message
            : 'No se pudo abrir el proyecto.',
        );
        return null;
      }
    },
    [project?.id],
  );

  const runResearch = useCallback(
    async (projectId: string, content: string) => {
      const result = await researchStudioProject(projectId, content);
      await refreshProgress(projectId);
      return result;
    },
    [refreshProgress],
  );

  const applyChatResult = async (
    projectId: string,
    result: Awaited<ReturnType<typeof chatStudioProject>>,
    onRenderJob?: (jobId: string) => void,
  ) => {
    setMessages(result.messages);
    await refreshProgress(projectId);
    if (result.toolsRun.includes('clone_style')) {
      await queryClient.invalidateQueries({ queryKey: ['styles', 'cards'] });
    }
    const didReconfigure = result.toolsRun.some((tool) =>
      tool.startsWith('reconfigure_'),
    );
    if (didReconfigure) {
      await queryClient.invalidateQueries({ queryKey: ['render-jobs'] });
    }
    if (result.toolsRun.includes('enqueue_render')) {
      const match = result.reply.match(/Render queued:\s*([a-f0-9-]+)/i);
      if (match) onRenderJob?.(match[1]);
      await queryClient.invalidateQueries({ queryKey: ['render-jobs'] });
    }
  };

  const sendAgentMessage = async (
    content: string,
    card: StyleCard | undefined,
    onRenderJob?: (jobId: string) => void,
  ) => {
    setAgentBusy(true);
    setSessionError(null);
    try {
      if (isUrlBatch(content)) {
        const batch = await batchStudioProjectsFromUrls({
          styleId,
          formatId,
          content,
        });
        await queryClient.invalidateQueries({
          queryKey: studioProjectsQueryKey,
        });
        const firstId = batch.projects[0]?.projectId;
        if (firstId) {
          await openProject(firstId);
          setProgressSnapshot(await getProjectStages(firstId));
          setMessages(await listProjectMessages(firstId));
        }
        return;
      }

      const active = await ensureProject(
        content.slice(0, 80),
        content,
        card?.title,
      );
      const result = await chatStudioProject(active.id, content);
      await applyChatResult(active.id, result, onRenderJob);
    } catch (error) {
      setSessionError(
        error instanceof Error ? error.message : 'Agent could not advance.',
      );
    } finally {
      setAgentBusy(false);
    }
  };

  const ingestAgentMessages = async (next: AgentMessage[]) => {
    setMessages(next);
    if (project) await refreshProgress(project.id);
  };

  return {
    project,
    progress,
    messages,
    agentBusy,
    sessionError,
    resetSession,
    ensureProject,
    openProject,
    refreshProgress,
    runResearch,
    sendAgentMessage,
    ingestAgentMessages,
  };
}
