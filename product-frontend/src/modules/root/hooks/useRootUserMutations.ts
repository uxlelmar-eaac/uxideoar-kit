'use client';

import { describeApiError } from '@/common/api/ApiError';
import { CURRENT_USER_QUERY_KEY } from '@/common/api/session.query-keys';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useCallback } from 'react';
import {
  createUser,
  deleteUser,
  restoreUser,
  requestPurge,
  purgeUser,
  updatePassword,
  updateRole,
  updateUser,
} from '../api/root-users.api';
import { rootQueryKeys } from '../model/root.query-keys';

/**
 * Mensaje de error listo para pintar, con el `requestId` de correlación.
 * Reemplaza al antiguo `extractMessage`, que hacía `err.message` a ciegas.
 */
export const extractMessage = (err: unknown): string =>
  describeApiError(err, 'Error en la operación');

/**
 * Invalida TODO el panel ROOT (listados, dashboard y stats) y, además, la
 * sesión actual: un ROOT puede estar editándose a sí mismo.
 */
export function useInvalidateRootQueries(): () => void {
  const queryClient = useQueryClient();
  return useCallback(() => {
    void queryClient.invalidateQueries({ queryKey: rootQueryKeys.all });
    void queryClient.invalidateQueries({ queryKey: CURRENT_USER_QUERY_KEY });
  }, [queryClient]);
}

export type RootUpdateUserBody = Parameters<typeof updateUser>[1];
export type RootCreateUserBody = Parameters<typeof createUser>[0];
export type RootPasswordBody = {
  currentPassword?: string;
  newPassword: string;
  confirmNewPassword: string;
};

/**
 * Mutaciones de usuarios del panel ROOT.
 *
 * TODA mutación de usuarios debe pasar por aquí: es lo único que invalida las
 * queries del panel. Llamar directamente a `api/root-users.api` desde un
 * componente deja la tabla y el dashboard mostrando datos viejos hasta que
 * alguien pulse "Actualizar".
 */
export function useRootUserMutations() {
  const invalidateRoot = useInvalidateRootQueries();

  const create = useMutation({
    mutationFn: createUser,
    onSuccess: invalidateRoot,
  });

  const update = useMutation({
    mutationFn: ({ userId, body }: { userId: number; body: RootUpdateUserBody }) =>
      updateUser(userId, body),
    onSuccess: invalidateRoot,
  });

  const remove = useMutation({
    mutationFn: deleteUser,
    onSuccess: invalidateRoot,
  });

  const restore = useMutation({
    mutationFn: restoreUser,
    onSuccess: invalidateRoot,
  });

  const purgeRequest = useMutation({
    mutationFn: ({ userId, reason }: { userId: number; reason?: string }) =>
      requestPurge(userId, reason),
    onSuccess: invalidateRoot,
  });

  const purge = useMutation<void, Error, number>({
    mutationFn: purgeUser,
    onSuccess: invalidateRoot,
  });

  const changePassword = useMutation({
    mutationFn: ({
      userId,
      body,
      targetUserRole,
    }: {
      userId: number;
      body: RootPasswordBody;
      targetUserRole: string;
    }) => updatePassword(userId, body, targetUserRole),
    onSuccess: invalidateRoot,
  });

  const changeRole = useMutation({
    mutationFn: ({ userId, role }: { userId: number; role: string }) =>
      updateRole(userId, role),
    onSuccess: invalidateRoot,
  });

  return {
    create: (body: RootCreateUserBody) => create.mutateAsync(body),
    update: (userId: number, body: RootUpdateUserBody) =>
      update.mutateAsync({ userId, body }),
    remove: (userId: number) => remove.mutateAsync(userId),
    restore: (userId: number) => restore.mutateAsync(userId),
    /** Purga completa: primero la marca, y solo si esa pasa, el borrado físico. */
    purge: async (userId: number, reason?: string) => {
      await purgeRequest.mutateAsync({ userId, reason });
      await purge.mutateAsync(userId);
    },
    changePassword: (userId: number, body: RootPasswordBody, targetUserRole: string) =>
      changePassword.mutateAsync({ userId, body, targetUserRole }),
    changeRole: (userId: number, role: string) => changeRole.mutateAsync({ userId, role }),

    /** Estados de envío, para deshabilitar botones en los modales. */
    isCreating: create.isPending,
    isUpdating: update.isPending,
    isRemoving: remove.isPending,
    isRestoring: restore.isPending,
    isChangingPassword: changePassword.isPending,
    isChangingRole: changeRole.isPending,

    extractMessage,
  };
}
