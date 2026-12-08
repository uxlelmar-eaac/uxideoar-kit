'use client';

import { useNotification } from '@/common/notifications/useNotification';
import { Button, Modal, Select } from '@/common/ui';
import React, { useState } from 'react';
import { useRootUserMutations } from '../../hooks/useRootUserMutations';
import type { RootUser } from '../../types/root.types';
import { ROLE_OPTIONS } from './user-form-options';

interface ChangeRoleModalContainerProps {
  user: RootUser;
  onClose: () => void;
}

/** Cambio de rol. La invalidación del panel la hace `useRootUserMutations`. */
export function ChangeRoleModalContainer({ user, onClose }: ChangeRoleModalContainerProps) {
  const [selectedRole, setSelectedRole] = useState(user.role);
  const { notify } = useNotification();
  const { changeRole, isChangingRole, extractMessage } = useRootUserMutations();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await changeRole(user.id, selectedRole);
      notify('Rol actualizado correctamente.', 'success');
      onClose();
    } catch (err: unknown) {
      notify(extractMessage(err), 'error');
    }
  };

  return (
    <Modal
      open
      onClose={onClose}
      title="Cambiar rol"
      description={user.email}
      size="sm"
      dismissible={!isChangingRole}
      onSubmit={handleSubmit}
      footer={
        <>
          <Button variant="ghost" onClick={onClose} disabled={isChangingRole}>
            Cancelar
          </Button>
          <Button type="submit" loading={isChangingRole} loadingLabel="Guardando…">
            Cambiar rol
          </Button>
        </>
      }
    >
      <Select
        label="Nuevo rol"
        options={ROLE_OPTIONS}
        value={selectedRole}
        onChange={e => setSelectedRole(e.target.value)}
        required
      />
    </Modal>
  );
}
