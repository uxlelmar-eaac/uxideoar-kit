'use client';

import { useNotification } from '@/common/notifications/useNotification';
import { Button, Input, Modal, Select } from '@/common/ui';
import React, { useState } from 'react';
import { useRootUserMutations } from '../../hooks/useRootUserMutations';
import type { RootUser } from '../../types/root.types';
import { PLAN_OPTIONS, ROLE_OPTIONS } from './user-form-options';

interface UserEditModalContainerProps {
  user: RootUser;
  onClose: () => void;
}

/** Edición de usuario. La invalidación del panel la hace `useRootUserMutations`. */
export function UserEditModalContainer({ user, onClose }: UserEditModalContainerProps) {
  const [formData, setFormData] = useState({
    username: user.username || '',
    name: user.name || '',
    email: user.email,
    role: user.role,
    plan: user.plan || '',
  });
  const { notify } = useNotification();
  const { update: updateUser, isUpdating, extractMessage } = useRootUserMutations();

  const update =
    (field: keyof typeof formData) =>
    (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) =>
      setFormData(prev => ({ ...prev, [field]: e.target.value }));

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    const hasChanges =
      formData.username !== (user.username || '') ||
      formData.name !== (user.name || '') ||
      formData.email !== user.email ||
      formData.role !== user.role ||
      formData.plan !== (user.plan || '');

    if (!hasChanges) {
      onClose();
      return;
    }

    try {
      await updateUser(user.id, { ...formData });
      notify('Usuario actualizado correctamente.', 'success');
      onClose();
    } catch (err: unknown) {
      notify(extractMessage(err), 'error');
    }
  };

  return (
    <Modal
      open
      onClose={onClose}
      title="Editar usuario"
      description={user.email}
      dismissible={!isUpdating}
      onSubmit={handleSubmit}
      footer={
        <>
          <Button variant="ghost" onClick={onClose} disabled={isUpdating}>
            Cancelar
          </Button>
          <Button type="submit" loading={isUpdating} loadingLabel="Guardando…">
            Guardar
          </Button>
        </>
      }
    >
      <Input
        label="Nombre de usuario"
        value={formData.username}
        onChange={update('username')}
        autoComplete="username"
        required
      />
      <Input label="Nombre" value={formData.name} onChange={update('name')} required />
      <Input
        label="Correo electrónico"
        type="email"
        value={formData.email}
        onChange={update('email')}
        autoComplete="email"
        required
      />
      <Select
        label="Rol"
        options={ROLE_OPTIONS}
        value={formData.role}
        onChange={update('role')}
        required
      />
      <Select label="Plan" options={PLAN_OPTIONS} value={formData.plan} onChange={update('plan')} />
    </Modal>
  );
}
