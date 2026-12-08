'use client';

import { validatePasswordChange } from '@/common/api/password-policy';
import { useNotification } from '@/common/notifications/useNotification';
import { Button, Input, Modal, PasswordPolicyHint } from '@/common/ui';
import React, { useState } from 'react';
import { useRootUserMutations } from '../../hooks/useRootUserMutations';
import type { RootUser } from '../../types/root.types';

interface ChangePasswordModalContainerProps {
  user: RootUser;
  onClose: () => void;
}

/**
 * Cambio de contraseña desde el panel ROOT.
 *
 * Valida la política completa del backend (12 caracteres con minúscula,
 * mayúscula, dígito y símbolo) antes de salir a red: el endpoint tiene un
 * límite de 5 intentos / 5 min y no conviene gastarlo en errores evidentes.
 */
export function ChangePasswordModalContainer({ user, onClose }: ChangePasswordModalContainerProps) {
  const [formData, setFormData] = useState({
    currentPassword: '',
    newPassword: '',
    confirmNewPassword: '',
  });
  const [error, setError] = useState('');
  const { notify } = useNotification();
  const { changePassword, isChangingPassword, extractMessage } = useRootUserMutations();

  const isRoot = user.role === 'ROOT';

  const update = (field: keyof typeof formData) => (e: React.ChangeEvent<HTMLInputElement>) => {
    setError('');
    setFormData(prev => ({ ...prev, [field]: e.target.value }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    const invalid = validatePasswordChange({
      newPassword: formData.newPassword,
      confirmNewPassword: formData.confirmNewPassword,
    });
    if (invalid) {
      setError(invalid);
      return;
    }

    try {
      await changePassword(
        user.id,
        {
          currentPassword: isRoot ? undefined : formData.currentPassword,
          newPassword: formData.newPassword,
          confirmNewPassword: formData.confirmNewPassword,
        },
        user.role,
      );
      notify('Contraseña actualizada correctamente.', 'success');
      onClose();
    } catch (err: unknown) {
      notify(extractMessage(err), 'error');
    }
  };

  return (
    <Modal
      open
      onClose={onClose}
      title="Cambiar contraseña"
      description={user.email}
      dismissible={!isChangingPassword}
      onSubmit={handleSubmit}
      footer={
        <>
          <Button variant="ghost" onClick={onClose} disabled={isChangingPassword}>
            Cancelar
          </Button>
          <Button type="submit" loading={isChangingPassword} loadingLabel="Cambiando…">
            Cambiar contraseña
          </Button>
        </>
      }
    >
      {!isRoot && (
        <Input
          label="Contraseña actual del usuario"
          type="password"
          value={formData.currentPassword}
          onChange={update('currentPassword')}
          autoComplete="off"
          hint={`Es la contraseña que tiene ahora ${user.email}, no la tuya de ROOT.`}
          required
        />
      )}
      <PasswordPolicyHint title="La nueva contraseña debe cumplir:" />
      <Input
        label="Nueva contraseña"
        type="password"
        value={formData.newPassword}
        onChange={update('newPassword')}
        autoComplete="new-password"
        minLength={12}
        required
      />
      <Input
        label="Confirmar nueva contraseña"
        type="password"
        value={formData.confirmNewPassword}
        onChange={update('confirmNewPassword')}
        autoComplete="new-password"
        minLength={12}
        error={error}
        required
      />
    </Modal>
  );
}
