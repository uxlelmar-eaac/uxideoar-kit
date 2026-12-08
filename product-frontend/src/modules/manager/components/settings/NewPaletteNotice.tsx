'use client';

import { Button } from '@/common/ui';
import styles from '../../styles/ColorSettings.module.css';

const COPY = {
  title: 'Hay una paleta nueva por defecto',
  body: 'Tienes una paleta guardada, así que sigues viendo la anterior. Pruébala sin perder la tuya: solo se guarda si pulsas «Guardar en mi perfil».',
  tryAction: 'Probarla',
  adoptAction: 'Usar la nueva y borrar la mía',
} as const;

interface NewPaletteNoticeProps {
  /** Only users with saved overrides keep seeing the old defaults. */
  hasSavedOverrides: boolean;
  onTryNewPalette: () => void;
  onAdoptNewPalette: () => void;
  disabled?: boolean;
}

export function NewPaletteNotice({
  hasSavedOverrides,
  onTryNewPalette,
  onAdoptNewPalette,
  disabled = false,
}: NewPaletteNoticeProps) {
  if (!hasSavedOverrides) return null;

  return (
    <aside className={styles.newPaletteNotice} aria-labelledby="new-palette-notice-title">
      <div>
        <h3 id="new-palette-notice-title" className={styles.newPaletteTitle}>
          {COPY.title}
        </h3>
        <p className={styles.newPaletteBody}>{COPY.body}</p>
      </div>
      <div className={styles.actions}>
        <Button size="sm" onClick={onTryNewPalette} disabled={disabled}>
          {COPY.tryAction}
        </Button>
        <Button variant="ghost" size="sm" onClick={onAdoptNewPalette} disabled={disabled}>
          {COPY.adoptAction}
        </Button>
      </div>
    </aside>
  );
}
