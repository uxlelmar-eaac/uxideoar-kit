'use client';

import React from 'react';
import type { PrimitiveKey } from '@/common/theme/primitives';
import { THEME_PRESETS, type ThemePresetId } from '@/common/theme/theme-presets';
import styles from '../../styles/ColorSettings.module.css';

const SWATCH_KEYS: readonly PrimitiveKey[] = ['--color-ink', '--color-brand', '--color-tone', '--color-canvas'];

export interface ThemePresetsProps {
  active: ThemePresetId | null;
  onApply: (palette: Record<PrimitiveKey, string>) => void;
  disabled?: boolean;
}

/** Preset picker: a preset only fills the draft; the editor still previews, audits and saves it. */
export function ThemePresets({ active, onApply, disabled }: ThemePresetsProps) {
  return (
    <div className={styles.presets} role="group" aria-label="Temas predefinidos">
      {THEME_PRESETS.map(preset => (
        <button
          key={preset.id}
          type="button"
          className={styles.preset}
          aria-pressed={preset.id === active}
          aria-label={preset.label}
          title={preset.description}
          disabled={disabled}
          onClick={() => onApply(preset.palette)}
        >
          <span className={styles.presetSwatches} aria-hidden>
            {SWATCH_KEYS.map(key => (
              <span
                key={key}
                className={styles.presetSwatch}
                style={{ '--sw-bg': preset.palette[key] } as React.CSSProperties}
              />
            ))}
          </span>
          <span className={styles.presetLabel}>{preset.label}</span>
          <span className={styles.presetDescription}>{preset.description}</span>
        </button>
      ))}
    </div>
  );
}
