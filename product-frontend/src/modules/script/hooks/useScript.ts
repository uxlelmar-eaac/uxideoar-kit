'use client';

import { useMutation, useQuery, useQueryClient, type QueryClient } from '@tanstack/react-query';
import {
  chatWithScript,
  createScript,
  deleteScript,
  draftScript,
  getScript,
  importProjectScript,
  linkScriptToProject,
  listScriptMessages,
  listScripts,
  listScriptVersions,
  restoreScriptVersion,
  reviewScriptWithAi,
  rewriteBlock,
  extendScript,
  fixScriptWithAi,
  saveScriptVersion,
  updateScript,
  writePublishCopy,
  type RewriteOp,
  type ScriptDetail,
  type ScriptPatch,
} from '../api/scripts.api';
import type { ScriptDraftTone } from '@/modules/studio/api/render-jobs.api';

/** How often an open script is re-read while the AI writes, to show its steps. */
const WRITING_POLL_MS = 1_500;

export const scriptKeys = {
  all: ['scripts'] as const,
  list: () => [...scriptKeys.all, 'list'] as const,
  detail: (id: string) => [...scriptKeys.all, 'detail', id] as const,
  draft: (id: string) => [...scriptKeys.all, 'draft', id] as const,
  messages: (id: string) => [...scriptKeys.all, 'messages', id] as const,
  versions: (id: string) => [...scriptKeys.all, 'versions', id] as const,
};

/** A link rewrites the project's `script.md` and its `scriptId`. */
export function invalidateScriptProjects(queryClient: QueryClient): void {
  for (const queryKey of [['studio'], ['studio-projects'], ['studio-library']]) {
    void queryClient.invalidateQueries({ queryKey });
  }
}

export function useScriptList(enabled = true) {
  return useQuery({ queryKey: scriptKeys.list(), queryFn: listScripts, staleTime: 10_000, enabled });
}

export function useScriptDetail(id: string | null) {
  const queryClient = useQueryClient();
  return useQuery({
    queryKey: scriptKeys.detail(id ?? ''),
    queryFn: () => getScript(id!),
    enabled: Boolean(id),
    refetchInterval: (query) =>
      query.state.data?.status === 'WRITING' || queryClient.isMutating({ mutationKey: scriptKeys.draft(id ?? '') }) > 0
        ? WRITING_POLL_MS
        : false,
  });
}

export function useScriptMessages(id: string, enabled: boolean) {
  return useQuery({ queryKey: scriptKeys.messages(id), queryFn: () => listScriptMessages(id), enabled });
}

export function useScriptVersions(id: string, enabled: boolean) {
  return useQuery({ queryKey: scriptKeys.versions(id), queryFn: () => listScriptVersions(id), enabled });
}

export function useCreateScript() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: createScript,
    onSuccess: (script) => {
      queryClient.setQueryData(scriptKeys.detail(script.id), script);
      void queryClient.invalidateQueries({ queryKey: scriptKeys.list() });
      if (script.projects.length > 0) invalidateScriptProjects(queryClient);
    },
  });
}

export function useImportProjectScript() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: importProjectScript,
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: scriptKeys.list() });
      invalidateScriptProjects(queryClient);
    },
  });
}

export function useLinkScript() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ scriptId, projectId }: { scriptId: string; projectId: string }) =>
      linkScriptToProject(scriptId, projectId),
    onSuccess: (script) => {
      queryClient.setQueryData(scriptKeys.detail(script.id), script);
      void queryClient.invalidateQueries({ queryKey: scriptKeys.list() });
      invalidateScriptProjects(queryClient);
    },
  });
}

/** Every change made from the workshop; each one refreshes the open script. */
export function useScriptActions(id: string) {
  const queryClient = useQueryClient();
  const store = (script: ScriptDetail) => queryClient.setQueryData(scriptKeys.detail(id), script);
  const refreshList = () => queryClient.invalidateQueries({ queryKey: scriptKeys.list() });
  const refreshVersions = () => queryClient.invalidateQueries({ queryKey: scriptKeys.versions(id) });

  return {
    update: useMutation({
      mutationFn: (patch: ScriptPatch) => updateScript(id, patch),
      onSuccess: (script, patch) => {
        store(script);
        void refreshList();
        if (patch.snapshot) void refreshVersions();
      },
    }),
    draft: useMutation({
      mutationKey: scriptKeys.draft(id),
      mutationFn: () => draftScript(id),
      onMutate: () =>
        queryClient.setQueryData<ScriptDetail>(scriptKeys.detail(id), (current) =>
          current ? { ...current, status: 'WRITING', lastError: null, progress: [] } : current,
        ),
      onSuccess: (script) => {
        store(script);
        void refreshVersions();
      },
      onError: () => queryClient.invalidateQueries({ queryKey: scriptKeys.detail(id) }),
      onSettled: refreshList,
    }),
    rewrite: useMutation({
      mutationFn: (input: { blockId: string; op: RewriteOp; tone?: ScriptDraftTone; selection?: string }) =>
        rewriteBlock(id, input),
    }),
    extend: useMutation({ mutationFn: () => extendScript(id) }),
    review: useMutation({ mutationFn: () => reviewScriptWithAi(id), onSuccess: store }),
    fix: useMutation({
      mutationFn: () => fixScriptWithAi(id),
      onSuccess: (script) => {
        store(script);
        void refreshVersions();
      },
    }),
    publish: useMutation({ mutationFn: () => writePublishCopy(id), onSuccess: store }),
    chat: useMutation({
      mutationFn: (message: string) => chatWithScript(id, message),
      onSuccess: () => queryClient.invalidateQueries({ queryKey: scriptKeys.messages(id) }),
    }),
    saveVersion: useMutation({
      mutationFn: (label?: string) => saveScriptVersion(id, label),
      onSuccess: (versions) => queryClient.setQueryData(scriptKeys.versions(id), versions),
    }),
    restore: useMutation({
      mutationFn: (versionId: string) => restoreScriptVersion(id, versionId),
      onSuccess: (script) => {
        store(script);
        void refreshVersions();
      },
    }),
    link: useMutation({
      mutationFn: (projectId: string) => linkScriptToProject(id, projectId),
      onSuccess: (script) => {
        store(script);
        invalidateScriptProjects(queryClient);
      },
    }),
    remove: useMutation({
      mutationFn: () => deleteScript(id),
      onSuccess: () => {
        queryClient.removeQueries({ queryKey: scriptKeys.detail(id) });
        void refreshList();
        invalidateScriptProjects(queryClient);
      },
    }),
  };
}
