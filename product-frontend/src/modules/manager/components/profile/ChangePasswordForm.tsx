'use client';

import { describeApiError, isApiError } from '@/common/api/ApiError';
import { validatePasswordChange } from '@/common/api/password-policy';
import { Button, Input, PasswordPolicyHint } from '@/common/ui';
import React, { useState } from 'react';
import styles from '../../styles/ChangePasswordForm.module.css';
import { usePatchUserPasswordMutation } from '../../hooks/useManagerProfileMutations';

/**
 * Cambio de la propia contraseña.
 *
 * `PATCH /users/me/password` identifica al usuario por el JWT (no se envía
 * `userId`) y aplica la política de 12 caracteres con minúscula, mayúscula,
 * dígito y símbolo. Aquí se valida lo mismo antes de salir a red, porque el
 * endpoint solo admite 5 intentos cada 5 minutos.
 */
const ChangePasswordForm: React.FC = () => {
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [error, setError] = useState('');
  const [confirmError, setConfirmError] = useState('');
  const [success, setSuccess] = useState('');
  const patchMutation = usePatchUserPasswordMutation();

  const resetFeedback = () => {
    setError('');
    setConfirmError('');
    setSuccess('');
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    resetFeedback();

    const invalid = validatePasswordChange({
      newPassword,
      confirmNewPassword: confirmPassword,
    });
    if (invalid) {
      setConfirmError(invalid);
      return;
    }

    try {
      await patchMutation.mutateAsync({
        currentPassword,
        newPassword,
        confirmNewPassword: confirmPassword,
      });
      setSuccess('Contraseña cambiada correctamente.');
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
    } catch (err: unknown) {
      // Se ramifica por `statusCode`, no por substrings del mensaje: el texto
      // del backend es para humanos y puede cambiar sin previo aviso.
      if (isApiError(err) && err.statusCode === 401) {
        setError('La contraseña actual no es correcta. No se cambió la contraseña.');
      } else {
        setError(describeApiError(err, 'Error al cambiar la contraseña.'));
      }
    }
  };

  return (
    <form
      className={styles.container}
      onSubmit={handleSubmit}
      aria-labelledby="change-password-title"
    >
      <h3 id="change-password-title">Cambiar contraseña</h3>

      <Input
        label="Contraseña actual"
        id="current-password"
        type="password"
        autoComplete="current-password"
        value={currentPassword}
        onChange={e => {
          setCurrentPassword(e.target.value);
          resetFeedback();
        }}
        required
      />

      <PasswordPolicyHint title="La nueva contraseña debe cumplir:" />

      <Input
        label="Nueva contraseña"
        id="new-password"
        type="password"
        autoComplete="new-password"
        minLength={12}
        value={newPassword}
        onChange={e => {
          setNewPassword(e.target.value);
          resetFeedback();
        }}
        required
      />
      <Input
        label="Confirmar nueva contraseña"
        id="confirm-new-password"
        type="password"
        autoComplete="new-password"
        minLength={12}
        value={confirmPassword}
        onChange={e => {
          setConfirmPassword(e.target.value);
          resetFeedback();
        }}
        error={confirmError}
        required
      />

      {/* Región viva: se anuncia el resultado sin mover el foco del usuario. */}
      <div aria-live="polite">
        {error && <p className={styles.error}>{error}</p>}
        {success && <p className={styles.success}>{success}</p>}
      </div>

      <div className={styles.actions}>
        <Button type="submit" loading={patchMutation.isPending} loadingLabel="Cambiando…">
          Cambiar contraseña
        </Button>
      </div>
    </form>
  );
};

export default ChangePasswordForm;
