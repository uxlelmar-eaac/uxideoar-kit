import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  createPresenter,
  deletePresenter,
  getCreativeCatalog,
  getCreativeProfile,
  getPresenterCapabilities,
  getProjectCreative,
  listPresenters,
  setCreativeProfile,
  setProjectCreative,
  updatePresenter,
  type PresenterInput,
  type ProjectCreativePatch,
  type VerticalId,
} from '../api/creative.api';

const CATALOG_KEY = ['creative', 'catalog'] as const;
const PROFILE_KEY = ['creative', 'profile'] as const;
export const PRESENTERS_KEY = ['presenters'] as const;
const projectKey = (projectId: string | null) => ['creative', 'project', projectId] as const;

/** The catalog is code on the server: it never changes while the page is open. */
export const useCreativeCatalog = () =>
  useQuery({ queryKey: CATALOG_KEY, queryFn: getCreativeCatalog, staleTime: Infinity });

export const useCreativeProfile = () => useQuery({ queryKey: PROFILE_KEY, queryFn: getCreativeProfile });

export function useSetCreativeProfile() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (vertical: VerticalId) => setCreativeProfile(vertical),
    onSuccess: (data) => client.setQueryData(PROFILE_KEY, data),
  });
}

export const useProjectCreative = (projectId: string | null) =>
  useQuery({
    queryKey: projectKey(projectId),
    queryFn: () => getProjectCreative(projectId as string),
    enabled: Boolean(projectId),
  });

export function useSetProjectCreative(projectId: string | null) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (patch: ProjectCreativePatch) => setProjectCreative(projectId as string, patch),
    onSuccess: (data) => client.setQueryData(projectKey(projectId), data),
  });
}

export const usePresenters = () => useQuery({ queryKey: PRESENTERS_KEY, queryFn: listPresenters });

export const usePresenterCapabilities = () =>
  useQuery({ queryKey: ['presenters', 'capabilities'], queryFn: getPresenterCapabilities });

export function usePresenterActions() {
  const client = useQueryClient();
  const refresh = () => client.invalidateQueries({ queryKey: PRESENTERS_KEY });
  return {
    create: useMutation({ mutationFn: (input: PresenterInput) => createPresenter(input), onSuccess: refresh }),
    update: useMutation({
      mutationFn: ({ id, input }: { id: string; input: PresenterInput }) => updatePresenter(id, input),
      onSuccess: refresh,
    }),
    remove: useMutation({ mutationFn: (id: string) => deletePresenter(id), onSuccess: refresh }),
  };
}
