'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  cancelRenderJob,
  createRenderJob,
  draftAngles,
  draftScript,
  getRenderJob,
  getRenderTemplates,
  isRenderJobClosed,
  retryRenderJob,
  type CreateRenderJobInput,
  type RenderJob,
  type RenderTemplate,
} from '../api/render-jobs.api';
import type { ScriptDraft, ScriptDraftRequest } from '../api/render-jobs.api';

const renderJobKeys = {
  all: ['render-jobs'] as const,
  detail: (jobId: string | null) => ['render-jobs', 'detail', jobId] as const,
  templates: ['render-templates'] as const,
};

/** Creates a job; it returns queued and the worker renders it afterwards. */
/**
 * Drafting costs a provider call, so it is a mutation with its own state and
 * never refetches on its own: the studio decides what to do with the answer.
 */
export function useScriptDraftMutation() {
  return useMutation<ScriptDraft, Error, ScriptDraftRequest>({
    mutationFn: draftScript,
  });
}

export function useAnglesMutation() {
  return useMutation<{ angles: [string, string, string] }, Error, ScriptDraftRequest>({
    mutationFn: draftAngles,
  });
}

export function useCreateRenderJobMutation() {
  return useMutation<RenderJob, Error, CreateRenderJobInput>({
    mutationFn: (input) => createRenderJob(input),
  });
}

/** Cancels an open job and refreshes its detail query. */
export function useCancelRenderJobMutation() {
  const queryClient = useQueryClient();
  return useMutation<RenderJob, Error, string>({
    mutationFn: (jobId) => cancelRenderJob(jobId),
    onSuccess: (job) => {
      queryClient.setQueryData(renderJobKeys.detail(job.id), job);
      void queryClient.invalidateQueries({ queryKey: renderJobKeys.all });
    },
  });
}

/** Re-queues a closed job as a new one and refreshes the catalog. */
export function useRetryRenderJobMutation() {
  const queryClient = useQueryClient();
  return useMutation<RenderJob, Error, string>({
    mutationFn: (jobId) => retryRenderJob(jobId),
    onSuccess: (job) => {
      queryClient.setQueryData(renderJobKeys.detail(job.id), job);
      void queryClient.invalidateQueries({ queryKey: renderJobKeys.all });
    },
  });
}

/**
 * Follows one job while it is open. Polling stops as soon as the job reaches a
 * final status, so a finished page stops making requests.
 */
export function useRenderJobQuery(jobId: string | null) {
  return useQuery<RenderJob>({
    queryKey: renderJobKeys.detail(jobId),
    queryFn: () => getRenderJob(jobId as string),
    enabled: Boolean(jobId),
    refetchInterval: (query) => {
      const status = query.state.data?.status;
      return status && isRenderJobClosed(status) ? false : 2_000;
    },
  });
}

/** The template catalog changes with a deploy, not with use: cache it a while. */
export function useRenderTemplatesQuery() {
  return useQuery<RenderTemplate[]>({
    queryKey: renderJobKeys.templates,
    queryFn: getRenderTemplates,
    staleTime: 5 * 60_000,
  });
}

