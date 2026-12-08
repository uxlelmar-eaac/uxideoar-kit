'use client';

import { validatePassword } from '@/common/api/password-policy';
import { useNotification } from '@/common/notifications/useNotification';
import { Button, Input, Modal, PasswordPolicyHint, Select } from '@/common/ui';
import React, { useState } from 'react';
import { useRootUserMutations } from '../../hooks/useRootUserMutations';
import { PLAN_OPTIONS, ROLE_OPTIONS } from './user-form-options';

interface CreateUserModalContainerProps {
  onClose: () => void;
}

/**
 * Alta de usuario del panel ROOT.
 *
 * La mutación pasa por `useRootUserMutations`, que invalida las queries del
 * panel: por eso ya no hay `onSave` ni refresco manual desde el listado.
 */
export function CreateUserModalContainer({ onClose }: CreateUserModalContainerProps) {
  const [formData, setFormData] = useState({
    username: '',
    name: '',
    email: '',
    passwordHash: '',
    role: 'CLIENT',
    plan: 'free',
  });
  const [passwordError, setPasswordError] = useState('');
  const { notify } = useNotification();
  const { create, isCreating, extractMessage } = useRootUserMutations();

  const update =
    (field: keyof typeof formData) =>
    (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => {
      if (field === 'passwordHash') setPasswordError('');
      setFormData(prev => ({ ...prev, [field]: e.target.value }));
    };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    // Se valida antes de salir a red: el backend aplica la misma política y
    // así el usuario ve el motivo exacto sin esperar al viaje de ida y vuelta.
    const invalidPassword = validatePassword(formData.passwordHash);
    if (invalidPassword) {
      setPasswordError(invalidPassword);
      return;
    }

    try {
      const created = await create({
        email: formData.email,
        role: formData.role,
        username: formData.username,
        name: formData.name,
        passwordHash: formData.passwordHash,
        plan: formData.plan,
      });
      if (created.accessEmailSent) {
        notify('Usuario creado. Le enviamos un correo con su acceso.', 'success');
      } else {
        notify(
          'Usuario creado, pero no se pudo enviar el correo de acceso: compártele tú el enlace y la contraseña temporal.',
          'alert',
        );
      }
      onClose();
    } catch (err: unknown) {
      notify(extractMessage(err), 'error');
    }
  };

  return (
    <Modal
      open
      onClose={onClose}
      title="Crear nuevo usuario"
      dismissible={!isCreating}
      onSubmit={handleSubmit}
      footer={
        <>
          <Button variant="ghost" onClick={onClose} disabled={isCreating}>
            Cancelar
          </Button>
          <Button type="submit" loading={isCreating} loadingLabel="Creando…">
            Crear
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
      <PasswordPolicyHint />
      <Input
        label="Contraseña"
        type="password"
        value={formData.passwordHash}
        onChange={update('passwordHash')}
        autoComplete="new-password"
        minLength={12}
        error={passwordError}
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
