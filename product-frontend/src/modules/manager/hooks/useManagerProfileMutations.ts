'use client';

import { describeApiError } from '@/common/api/ApiError';
import { useInvalidateCurrentUser } from '@/common/hooks/useCurrentUser';
import { useMutation } from '@tanstack/react-query';
import { deleteOwnAccount, patchOwnPassword, patchOwnProfile } from '../api/users-me.api';

/**
 * Mutaciones del perfil propio.
 *
 * Ninguna recibe ya `userId`: el backend resuelve la identidad desde el JWT en
 * `/users/me*` y las rutas por `:id` exigen rol ROOT. Mandar un id desde aquí
 * era, además, el vector del IDOR original.
 */

export function usePatchUserProfileMutation() {
  const invalidate = useInvalidateCurrentUser();
  return useMutation({
    mutationFn: (body: { username: string; name: string; email: string }) => patchOwnProfile(body),
    onSuccess: () => {
      void invalidate();
    },
  });
}

export function usePatchUserPasswordMutation() {
  return useMutation({
    mutationFn: (body: {
      currentPassword: string;
      newPassword: string;
      confirmNewPassword: string;
    }) => patchOwnPassword(body),
  });
}

export function useDeleteUserAccountMutation() {
  return useMutation({
    mutationFn: () => deleteOwnAccount(),
  });
}

/**
 * Texto de error listo para pintar, con el `requestId` de correlación.
 * Úsalo en los formularios en vez de `err.message` a pelo.
 */
export const describeProfileError = describeApiError;
