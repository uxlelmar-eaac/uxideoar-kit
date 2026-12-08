'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { getUsers } from '@/modules/root/api/root-users.api';
import {
  getMyModules,
  getUserAccess,
  setUserAccess,
  type ModuleGrant,
  type UserAccessView,
} from '../api/module-access.api';

const accessKeys = {
  all: ['access'] as const,
  mine: ['access', 'modules'] as const,
  user: (userId: number | null) => ['access', 'user', userId] as const,
  users: ['access', 'users'] as const,
};

/** The catalog resolved for whoever is logged in. */
export function useMyModulesQuery() {
  return useQuery({
    queryKey: accessKeys.mine,
    queryFn: getMyModules,
    staleTime: 60_000,
  });
}

/** Every user, so root can pick one to configure. */
export function useAccessUsersQuery() {
  return useQuery({
    queryKey: accessKeys.users,
    queryFn: () => getUsers({ limit: 100 }),
    select: (response) => response.users,
  });
}

export function useUserAccessQuery(userId: number | null) {
  return useQuery<UserAccessView>({
    queryKey: accessKeys.user(userId),
    queryFn: () => getUserAccess(userId as number),
    enabled: userId !== null,
  });
}

/** Saving replaces the whole matrix, so the user view is what gets refreshed. */
export function useSetUserAccessMutation(userId: number | null) {
  const queryClient = useQueryClient();
  return useMutation<UserAccessView, Error, readonly ModuleGrant[]>({
    mutationFn: (grants) => setUserAccess(userId as number, grants),
    onSuccess: (view) => {
      queryClient.setQueryData(accessKeys.user(userId), view);
    },
  });
}
