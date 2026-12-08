'use client';

import { describeApiError } from '@/common/api/ApiError';
import { LOGIN_PATH } from '@/common/core/access/panelPermissions';
import { useNotification } from '@/common/notifications/useNotification';
import { Button, Input, Modal } from '@/common/ui';
import { useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'next/navigation';
import React, { useState } from 'react';
import { HiExclamationTriangle } from 'react-icons/hi2';
import styles from '../../styles/DeleteAccountButton.module.css';
import { logoutQuietly } from '../../api/auth-session.api';
import { useDeleteUserAccountMutation } from '../../hooks/useManagerProfileMutations';

const CONFIRM_WORD = 'ELIMINAR';

/**
 * Baja lógica de la propia cuenta.
 *
 * `DELETE /users/me` resuelve la identidad desde el JWT: no se envía `userId`.
 * Tras darse de baja se cierra sesión en el servidor, se VACÍA la caché de
 * React Query (los datos pertenecen a una sesión que ya no existe) y se navega
 * con el router; antes era `window.location.href`, que recargaba la app entera
 * y dejaba la caché intacta durante el proceso.
 */
const DeleteAccountButton: React.FC = () => {
  const [showModal, setShowModal] = useState(false);
  const [confirmText, setConfirmText] = useState('');
  const { notify } = useNotification();
  const router = useRouter();
  const queryClient = useQueryClient();
  const deleteMutation = useDeleteUserAccountMutation();

  const loading = deleteMutation.isPending;
  const canConfirm = confirmText === CONFIRM_WORD;

  const handleDelete = async () => {
    if (!canConfirm) {
      notify(`Debes escribir "${CONFIRM_WORD}" para confirmar`, 'error');
      return;
    }

    try {
      await deleteMutation.mutateAsync();
    } catch (err: unknown) {
      notify(describeApiError(err, 'Error al eliminar la cuenta'), 'error');
      return;
    }

    // La cuenta ya está dada de baja: pase lo que pase con el logout hay que
    // sacar al usuario de la app, así que se usa la variante tolerante.
    await logoutQuietly();
    queryClient.clear();
    router.replace(LOGIN_PATH);
    router.refresh();
  };

  const openModal = () => {
    setShowModal(true);
    setConfirmText('');
  };

  const closeModal = () => {
    setShowModal(false);
    setConfirmText('');
  };

  return (
    <>
      <Button variant="danger" onClick={openModal} loading={loading} loadingLabel="Desactivando…">
        Desactivar cuenta
      </Button>

      <Modal
        open={showModal}
        onClose={closeModal}
        title="Desactivar cuenta"
        description="Esta acción desactiva tu cuenta y cierra tu sesión."
        dismissible={!loading}
        footer={
          <>
            <Button variant="ghost" onClick={closeModal} disabled={loading}>
              Cancelar
            </Button>
            <Button
              variant="danger"
              onClick={handleDelete}
              disabled={!canConfirm}
              loading={loading}
              loadingLabel="Desactivando cuenta…"
            >
              Sí, desactivar mi cuenta
            </Button>
          </>
        }
      >
        <div className={styles.warningSection}>
          <h3 className={styles.warningTitle}>
            <HiExclamationTriangle size={20} aria-hidden="true" /> Advertencia: esta acción
            desactiva tu cuenta
          </h3>

          <ul className={styles.consequencesList}>
            <li className={styles.consequenceItem}>
              Tu cuenta quedará marcada como eliminada (borrado lógico).
            </li>
            <li className={styles.consequenceItem}>Se cerrará tu sesión actual automáticamente.</li>
            <li className={styles.consequenceItem}>
              No podrás volver a iniciar sesión con esta cuenta.
            </li>
            <li className={styles.consequenceItem}>
              Para recuperarla tendrás que solicitar soporte administrativo.
            </li>
          </ul>
        </div>

        <Input
          label={`Escribe "${CONFIRM_WORD}" para confirmar`}
          id="delete-account-confirm"
          value={confirmText}
          onChange={e => setConfirmText(e.target.value)}
          placeholder={CONFIRM_WORD}
          autoComplete="off"
          disabled={loading}
        />
      </Modal>
    </>
  );
};

export default DeleteAccountButton;
