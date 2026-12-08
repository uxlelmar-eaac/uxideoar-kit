'use client';

import { useMutation, useQuery, useQueryClient, type QueryClient } from '@tanstack/react-query';
import {
  addResearchSource,
  addSearchHits,
  askResearch,
  createResearch,
  deleteResearch,
  deleteResearchSource,
  factCheckResearch,
  getResearch,
  getResearchSource,
  importProjectResearch,
  linkResearchToProject,
  listResearch,
  listResearchMessages,
  listSearchEngines,
  refetchResearchSource,
  runResearch,
  setSourceIncluded,
  updateResearch,
  uploadResearchFile,
  type ResearchDetail,
  type ResearchPatch,
  type SearchHit,
} from '../api/research.api';

/** While the backend reads links or writes the brief, the detail is polled at this pace. */
const BUSY_POLL_MS = 2_000;

export const researchKeys = {
  all: ['research'] as const,
  list: () => [...researchKeys.all, 'list'] as const,
  detail: (id: string) => [...researchKeys.all, 'detail', id] as const,
  messages: (id: string) => [...researchKeys.all, 'messages', id] as const,
  source: (id: string, sourceId: string) => [...researchKeys.all, 'source', id, sourceId] as const,
  engines: () => [...researchKeys.all, 'engines'] as const,
};

/** A link rewrites the project's `research.md` and its `researchId`. */
export function invalidateLinkedProjects(queryClient: QueryClient): void {
  for (const queryKey of [['studio'], ['studio-projects'], ['studio-research-library']]) {
    void queryClient.invalidateQueries({ queryKey });
  }
}

export function useLinkResearch() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ researchId, projectId }: { researchId: string; projectId: string }) =>
      linkResearchToProject(researchId, projectId),
    onSuccess: (research) => {
      queryClient.setQueryData(researchKeys.detail(research.id), research);
      invalidateLinkedProjects(queryClient);
    },
  });
}

export function isResearchBusy(research: ResearchDetail | undefined): boolean {
  if (!research) return false;
  return research.status === 'RUNNING' || research.sources.some((source) => source.status === 'PENDING');
}

export function useResearchList() {
  return useQuery({ queryKey: researchKeys.list(), queryFn: listResearch, staleTime: 10_000 });
}

export function useResearchDetail(id: string) {
  return useQuery({
    queryKey: researchKeys.detail(id),
    queryFn: () => getResearch(id),
    refetchInterval: (query) => (isResearchBusy(query.state.data) ? BUSY_POLL_MS : false),
  });
}

export function useResearchMessages(id: string, enabled: boolean) {
  return useQuery({ queryKey: researchKeys.messages(id), queryFn: () => listResearchMessages(id), enabled });
}

export function useResearchSourceText(id: string, sourceId: string | null) {
  return useQuery({
    queryKey: researchKeys.source(id, sourceId ?? ''),
    queryFn: () => getResearchSource(id, sourceId!),
    enabled: Boolean(sourceId),
  });
}

export function useSearchEngines() {
  return useQuery({ queryKey: researchKeys.engines(), queryFn: listSearchEngines, staleTime: 60_000 });
}

export function useCreateResearch() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: createResearch,
    onSuccess: (research) => {
      queryClient.setQueryData(researchKeys.detail(research.id), research);
      void queryClient.invalidateQueries({ queryKey: researchKeys.list() });
    },
  });
}

export function useImportProjectResearch() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: importProjectResearch,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: researchKeys.list() }),
  });
}

/** Every change made from the workshop; each one refreshes the open research. */
export function useResearchActions(id: string) {
  const queryClient = useQueryClient();
  const store = (research: ResearchDetail) => queryClient.setQueryData(researchKeys.detail(id), research);
  const refresh = () =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: researchKeys.detail(id) }),
      queryClient.invalidateQueries({ queryKey: researchKeys.list() }),
    ]);

  return {
    update: useMutation({
      mutationFn: (patch: ResearchPatch) => updateResearch(id, patch),
      // Choosing an angle or editing a fact shows at once; the server answer replaces it.
      onMutate: (patch) => {
        const previous = queryClient.getQueryData<ResearchDetail>(researchKeys.detail(id));
        if (previous) queryClient.setQueryData<ResearchDetail>(researchKeys.detail(id), { ...previous, ...patch } as ResearchDetail);
        return { previous };
      },
      onError: (_error, _patch, context) => {
        if (context?.previous) store(context.previous);
      },
      onSuccess: store,
    }),
    run: useMutation({
      mutationFn: () => runResearch(id),
      // Marking the cached research as running starts the polling that shows its live progress.
      onMutate: () =>
        queryClient.setQueryData<ResearchDetail>(researchKeys.detail(id), (current) =>
          current ? { ...current, status: 'RUNNING', lastError: null, progress: [] } : current,
        ),
      onSuccess: store,
      onSettled: refresh,
    }),
    factCheck: useMutation({ mutationFn: () => factCheckResearch(id), onSuccess: store }),
    addSource: useMutation({ mutationFn: (input: string) => addResearchSource(id, input), onSettled: refresh }),
    uploadFile: useMutation({ mutationFn: (file: File) => uploadResearchFile(id, file), onSettled: refresh }),
    addHits: useMutation({ mutationFn: (hits: SearchHit[]) => addSearchHits(id, hits), onSettled: refresh }),
    setIncluded: useMutation({
      mutationFn: ({ sourceId, included }: { sourceId: string; included: boolean }) =>
        setSourceIncluded(id, sourceId, included),
      onSettled: refresh,
    }),
    removeSource: useMutation({
      mutationFn: (sourceId: string) => deleteResearchSource(id, sourceId),
      onSettled: refresh,
    }),
    refetchSource: useMutation({
      mutationFn: (sourceId: string) => refetchResearchSource(id, sourceId),
      onSettled: refresh,
    }),
    ask: useMutation({
      mutationFn: (question: string) => askResearch(id, question),
      onSuccess: () => queryClient.invalidateQueries({ queryKey: researchKeys.messages(id) }),
    }),
    link: useMutation({
      mutationFn: (projectId: string) => linkResearchToProject(id, projectId),
      onSuccess: (research) => {
        store(research);
        invalidateLinkedProjects(queryClient);
      },
    }),
    remove: useMutation({
      mutationFn: () => deleteResearch(id),
      onSuccess: () => {
        queryClient.removeQueries({ queryKey: researchKeys.detail(id) });
        void queryClient.invalidateQueries({ queryKey: researchKeys.list() });
      },
    }),
  };
}
