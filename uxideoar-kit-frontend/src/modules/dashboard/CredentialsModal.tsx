'use client';

import React, { useState } from 'react';
import { Banner, Button, Modal, type StatusTone } from '@/common/ui';
import type { StackAction } from '@/common/api/kit-types';

/**
 * Credenciales del ROOT generado en el PRIMER inicio: se muestran UNA sola
 * vez (la API solo las devuelve cuando crea el .env). Con botón copiar y
 * recordatorio de la ruta del .env.
 */
export function CredentialsModal({
  credentials,
  onClose,
}: {
  credentials: NonNullable<StackAction['initialRootCredentials']> | null;
  onClose: () => void;
}) {
  const [copied, setCopied] = useState(false);
  if (!credentials) return null;

  const copy = async (): Promise<void> => {
    await navigator.clipboard.writeText(
      `Correo: ${credentials.email}\nContraseña: ${credentials.password}`,
    );
    setCopied(true);
  };

  return (
    <Modal
      open
      onClose={onClose}
      title='Credenciales del usuario ROOT (solo esta vez)'
      confirmLabel='Entendido, ya las guardé'
      onConfirm={onClose}
    >
      <Banner tone='warning' title='Guárdalas ahora'>
        Esta contraseña se muestra <strong>solo esta vez</strong>. También quedó
        guardada en el archivo <code>.env</code> de tu carpeta de datos del Kit.
      </Banner>
      <div className='credential-lines'>
        <p>
          Correo: <strong>{credentials.email}</strong>
        </p>
        <p>
          Contraseña: <strong>{credentials.password}</strong>
        </p>
        <Button variant='secondary' size='sm' onClick={() => void copy()}>
          {copied ? '¡Copiado!' : 'Copiar credenciales'}
        </Button>
      </div>
    </Modal>
  );
}

/** Estado general del stack -> tono y texto del badge de Inicio. */
export const stackStatusView = (
  status:
    | { running: boolean; backendHealth?: { database?: boolean } | null }
    | undefined,
): { tone: StatusTone; label: string } => {
  if (!status) return { tone: 'off', label: 'Comprobando…' };
  if (!status.running) return { tone: 'neutral', label: 'Detenido' };
  if (status.backendHealth?.database === false) {
    return { tone: 'warning', label: 'Degradado' };
  }
  return { tone: 'ok', label: 'Activo' };
};
