'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  assignAiScriptSlot,
  connectAiProvider,
  disconnectAiProvider,
  getAiSubscription,
  getAiOverview,
  listAiOAuthProjects,
  listAiProviders,
  runAiSubscriptionAction,
  startAiOAuth,
  verifyAiProvider,
  type AiSubscription,
  type AiSubscriptionAction,
  type AiCloudProject,
  type AiConnectInput,
  type AiOverview,
  type AiProvider,
  type AiVerifyResult,
} from '../api/ai-connections.api';

const aiKeys = {
  providers: ['ai', 'providers'] as const,
};

/** The catalog is small and changes when the user acts, not with time. */
export function useAiProvidersQuery() {
  return useQuery<AiProvider[]>({
    queryKey: aiKeys.providers,
    queryFn: listAiProviders,
    staleTime: 30_000,
  });
}

export function useConnectAiProviderMutation() {
  const queryClient = useQueryClient();
  return useMutation<AiProvider, Error, { providerId: string; input: AiConnectInput }>({
    mutationFn: ({ providerId, input }) => connectAiProvider(providerId, input),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: aiKeys.providers }),
  });
}

export function useVerifyAiProviderMutation() {
  const queryClient = useQueryClient();
  return useMutation<AiVerifyResult, Error, string>({
    mutationFn: verifyAiProvider,
    // El estado del proveedor cambia con la verificación: se relee el catálogo.
    onSuccess: () => queryClient.invalidateQueries({ queryKey: aiKeys.providers }),
  });
}

export function useAssignAiScriptSlotMutation() {
  const queryClient = useQueryClient();
  return useMutation<AiProvider, Error, string>({
    mutationFn: assignAiScriptSlot,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: aiKeys.providers }),
  });
}

export function useStartAiOAuthMutation() {
  return useMutation<{ authorizeUrl: string }, Error, string>({ mutationFn: startAiOAuth });
}

/** Only after sign-in: the projects belong to the Google account, not to us. */
export function useAiOAuthProjectsQuery(providerId: string, enabled: boolean) {
  return useQuery<AiCloudProject[]>({
    queryKey: ['ai', 'oauth-projects', providerId],
    queryFn: () => listAiOAuthProjects(providerId),
    enabled,
    staleTime: 60_000,
    retry: false,
  });
}

const subscriptionBusy = (subscription: AiSubscription | undefined): boolean =>
  !!subscription && (subscription.installing || subscription.account.connecting !== null);

/** Polled every 2 s while the agent downloads or the browser sign-in is pending. */
export function useAiSubscriptionQuery(providerId: string) {
  return useQuery<AiSubscription>({
    queryKey: ['ai', 'subscription', providerId],
    queryFn: () => getAiSubscription(providerId),
    staleTime: 15_000,
    retry: false,
    refetchInterval: (query) => (subscriptionBusy(query.state.data) ? 2_000 : false),
  });
}

export function useAiSubscriptionActionMutation(providerId: string) {
  const queryClient = useQueryClient();
  return useMutation<AiSubscription, Error, { action: AiSubscriptionAction; code?: string }>({
    mutationFn: ({ action, code }) => runAiSubscriptionAction(providerId, action, code),
    onSuccess: (subscription) => {
      queryClient.setQueryData(['ai', 'subscription', providerId], subscription);
      void queryClient.invalidateQueries({ queryKey: aiKeys.providers });
    },
  });
}

export function useDisconnectAiProviderMutation() {
  const queryClient = useQueryClient();
  return useMutation<void, Error, string>({
    mutationFn: disconnectAiProvider,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: aiKeys.providers }),
  });
}

/** Vista de root: todas las conexiones, sin secretos. */
export function useAiOverviewQuery() {
  return useQuery<AiOverview>({
    queryKey: ['ai', 'overview'],
    queryFn: getAiOverview,
    staleTime: 30_000,
  });
}
