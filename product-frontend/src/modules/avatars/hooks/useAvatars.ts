'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect } from 'react';
import {
  type Avatar,
  avatarEventsUrl,
  getAvatar,
  getAvatarCatalog,
  listAvatars,
} from '../api/avatars.api';

export const avatarKeys = {
  all: ['avatars'] as const,
  list: (archived: boolean) => ['avatars', 'list', archived] as const,
  one: (id: string) => ['avatars', 'one', id] as const,
  catalog: ['avatars', 'catalog'] as const,
};

export const useAvatarList = (archived = false) =>
  useQuery({
    queryKey: avatarKeys.list(archived),
    queryFn: () => listAvatars(archived),
    retry: false,
  });

export const useAvatarCatalog = () =>
  useQuery({ queryKey: avatarKeys.catalog, queryFn: getAvatarCatalog, staleTime: Infinity });

/** One avatar; while it generates, the SSE stream keeps the cached view fresh (AV-2.6). */
export function useAvatar(id: string) {
  const queryClient = useQueryClient();
  const query = useQuery({
    queryKey: avatarKeys.one(id),
    queryFn: () => getAvatar(id),
    retry: false,
  });
  const generating = query.data?.status === 'generating';
  useEffect(() => {
    if (!generating || typeof EventSource === 'undefined') return;
    const source = new EventSource(avatarEventsUrl(id));
    source.onmessage = (event: MessageEvent<string>) => {
      try {
        const view = JSON.parse(event.data) as Avatar;
        queryClient.setQueryData(avatarKeys.one(id), view);
        if (view.status !== 'generating') {
          source.close();
          void queryClient.invalidateQueries({ queryKey: ['avatars', 'list'] });
        }
      } catch {
        /* a broken frame is skipped; the next one carries the whole view */
      }
    };
    source.onerror = () => source.close();
    return () => source.close();
  }, [generating, id, queryClient]);
  return query;
}

/** Runs one avatar action and stores the view it returns. */
export function useAvatarAction<A>(id: string, run: (args: A) => Promise<Avatar>) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: run,
    onSuccess: view => {
      queryClient.setQueryData(avatarKeys.one(id), view);
      void queryClient.invalidateQueries({ queryKey: ['avatars', 'list'] });
    },
  });
}
