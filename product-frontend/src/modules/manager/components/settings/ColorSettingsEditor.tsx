'use client';

import { useNotification } from '@/common/notifications/useNotification';
import { bestOnColor, contrastRatio, wcagLevel } from '@/common/theme/contrast';
import { auditPalette, failingChecks } from '@/common/theme/theme-audit';
import {
  DEFAULT_PALETTE,
  PRIMITIVE_KEYS,
  PRIMITIVE_PAIRS,
  type PrimitiveKey,
  type ThemeOverrides,
} from '@/common/theme/primitives';
import { matchPreset } from '@/common/theme/theme-presets';
import { useTheme } from '@/common/theme/ThemeProvider';
import { Button, Checkbox, Input } from '@/common/ui';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import styles from '../../styles/ColorSettings.module.css';
import { NewPaletteNotice } from './NewPaletteNotice';
import { ThemePresets } from './ThemePresets';

type Palette = Record<PrimitiveKey, string>;

const HEX_RE = /^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/;
/** Retardo antes de propagar el color al estado de React (ver setColor). */
const SYNC_DEBOUNCE_MS = 120;

function buildPalette(saved: ThemeOverrides): Palette {
  return { ...DEFAULT_PALETTE, ...saved } as Palette;
}

/** Solo las claves que difieren del default (lo que se persiste). */
function diffFromDefault(palette: Palette): ThemeOverrides {
  const out: ThemeOverrides = {};
  for (const key of PRIMITIVE_KEYS) {
    if (palette[key] && palette[key].toLowerCase() !== DEFAULT_PALETTE[key].toLowerCase()) {
      out[key] = palette[key];
    }
  }
  return out;
}

/** Asegura 6 dígitos para <input type="color">. */
function toColorInput(hex: string): string {
  let h = hex.replace(/^#/, '');
  if (h.length === 3) h = h.split('').map((c) => c + c).join('');
  return `#${h}`.slice(0, 7);
}

const ColorSettingsEditor: React.FC = () => {
  const { saved, preview, clearPreview, save, reset } = useTheme();
  const { notify } = useNotification();

  const [palette, setPalette] = useState<Palette>(() => buildPalette(saved));
  const [saving, setSaving] = useState(false);
  const [forceUnsafe, setForceUnsafe] = useState(false);

  const draftRef = useRef<Palette>(palette);
  const syncTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Sincroniza el borrador con lo guardado en carga / guardado / restauración.
  useEffect(() => {
    const next = buildPalette(saved);
    draftRef.current = next;
    setPalette(next);
  }, [saved]);

  // Al desmontar el editor, descarta cualquier preview no guardado y limpia
  // los estilos escritos directamente en <html>.
  useEffect(() => {
    return () => {
      if (syncTimer.current) clearTimeout(syncTimer.current);
      for (const key of PRIMITIVE_KEYS) {
        document.documentElement.style.removeProperty(key);
      }
      clearPreview();
    };
  }, [clearPreview]);

  /** `<input type="color">` fires onChange while dragging: paint on <html> now, sync React state debounced. */
  const setColor = useCallback(
    (key: PrimitiveKey, value: string) => {
      draftRef.current = { ...draftRef.current, [key]: value };
      document.documentElement.style.setProperty(key, value);

      if (syncTimer.current) clearTimeout(syncTimer.current);
      syncTimer.current = setTimeout(() => {
        const next = draftRef.current;
        setPalette(next);
        preview(diffFromDefault(next));
      }, SYNC_DEBOUNCE_MS);
    },
    [preview],
  );

  const applyHex = useCallback(
    (key: PrimitiveKey, raw: string) => {
      const v = raw.trim().toLowerCase();
      if (HEX_RE.test(v)) setColor(key, v);
    },
    [setColor],
  );

  const isDirty = useMemo(() => {
    const savedPalette = buildPalette(saved);
    return PRIMITIVE_KEYS.some(
      (k) => palette[k].toLowerCase() !== savedPalette[k].toLowerCase(),
    );
  }, [palette, saved]);

  // Audit the real UI combinations, not only the nominal on-X/X pairs.
  const audit = useMemo(() => auditPalette(palette), [palette]);
  const failures = useMemo(() => failingChecks(audit), [audit]);
  const realFailures = useMemo(() => failures.filter((f) => f.real), [failures]);

  // Cualquier cambio invalida una confirmación previa de "guardar igualmente".
  useEffect(() => {
    setForceUnsafe(false);
  }, [palette]);

  const blocked = failures.length > 0 && !forceUnsafe;

  const clearInlineOverrides = useCallback(() => {
    for (const key of PRIMITIVE_KEYS) {
      document.documentElement.style.removeProperty(key);
    }
  }, []);

  const handleSave = useCallback(async () => {
    if (blocked) {
      notify(
        `Hay ${failures.length} combinación(es) con contraste insuficiente. Corrígelas o confirma que quieres guardarlas igualmente.`,
        'error',
      );
      return;
    }
    setSaving(true);
    try {
      await save(diffFromDefault(palette));
      clearInlineOverrides();
      notify('Colores guardados en tu perfil', 'success');
    } catch {
      notify('No se pudieron guardar los colores', 'error');
    } finally {
      setSaving(false);
    }
  }, [blocked, failures.length, palette, save, notify, clearInlineOverrides]);

  const handleReset = useCallback(async () => {
    setSaving(true);
    try {
      await reset();
      clearInlineOverrides();
      notify('Colores restaurados a los valores por defecto', 'success');
    } catch {
      notify('No se pudo restaurar', 'error');
    } finally {
      setSaving(false);
    }
  }, [reset, notify, clearInlineOverrides]);

  const applyPalette = useCallback((next: Palette) => {
    clearInlineOverrides();
    draftRef.current = { ...next };
    setPalette(draftRef.current);
    preview(diffFromDefault(draftRef.current));
  }, [clearInlineOverrides, preview]);

  const handleDiscard = useCallback(() => {
    clearInlineOverrides();
    clearPreview();
    const next = buildPalette(saved);
    draftRef.current = next;
    setPalette(next);
  }, [clearPreview, saved, clearInlineOverrides]);

  return (
    <section className={styles.wrap}>
      <header className={styles.header}>
        <div>
          <h2 className={styles.title}>Colores de la aplicación</h2>
          <p className={styles.subtitle}>
            Personaliza los 20 colores base del sistema. Los cambios se previsualizan al
            instante y se guardan en tu perfil: cada usuario tiene su propia paleta.
          </p>
        </div>
        <div className={styles.actions}>
          <Button variant="ghost" size="sm" onClick={handleDiscard} disabled={saving || !isDirty}>
            Descartar cambios
          </Button>
          <Button variant="ghost" size="sm" onClick={handleReset} disabled={saving}>
            Restaurar por defecto
          </Button>
          <Button size="sm" onClick={handleSave} disabled={!isDirty || blocked} loading={saving}>
            Guardar en mi perfil
          </Button>
        </div>
      </header>

      <NewPaletteNotice
        hasSavedOverrides={Object.keys(saved).length > 0}
        onTryNewPalette={() => applyPalette(DEFAULT_PALETTE)}
        onAdoptNewPalette={handleReset}
        disabled={saving}
      />

      <ThemePresets active={matchPreset(palette)} onApply={applyPalette} disabled={saving} />

      {failures.length > 0 && (
        <div className={styles.auditPanel} role="alert" aria-live="assertive">
          <h3 className={styles.auditTitle}>
            {failures.length} combinación(es) no alcanzan el mínimo AA (4.5:1)
          </h3>
          <ul className={styles.auditList}>
            {failures.map((f) => (
              <li key={f.id} className={f.real ? styles.auditItemReal : styles.auditItem}>
                {f.real && <strong>Uso real: </strong>}
                {f.label} — {f.ratio ? `${f.ratio.toFixed(2)}:1` : 'color inválido'}
              </li>
            ))}
          </ul>
          {realFailures.length > 0 && (
            <p className={styles.auditWarning}>
              Al menos una combinación afecta a texto que se usa de verdad en la interfaz:
              guardarla dejará la aplicación ilegible.
            </p>
          )}
          <Checkbox
            className={styles.auditConfirm}
            checked={forceUnsafe}
            onChange={(e) => setForceUnsafe(e.target.checked)}
            label="Entiendo el riesgo y quiero guardar esta paleta igualmente"
          />
        </div>
      )}

      <div className={styles.grid}>
        {PRIMITIVE_PAIRS.map((pair) => {
          const baseVal = palette[pair.base.key];
          const onVal = palette[pair.on.key];
          const ratio = contrastRatio(onVal, baseVal);
          const level = wcagLevel(ratio);
          const ratioLabel = ratio ? `${ratio.toFixed(2)}:1` : '—';

          return (
            <article key={pair.base.key} className={styles.card}>
              {/* Muestra de contraste real base/on. Los valores dinámicos elegidos
                  por el usuario se pasan por variables CSS (no color inline). */}
              <div
                className={styles.swatchPreview}
                style={
                  {
                    '--sw-bg': baseVal,
                    '--sw-fg': onVal,
                  } as React.CSSProperties
                }
                aria-hidden
              >
                Aa
              </div>

              <div className={styles.fields}>
                <ColorField
                  label={pair.base.label}
                  hint={pair.base.hint}
                  value={baseVal}
                  onColor={(v) => setColor(pair.base.key, v)}
                  onHex={(v) => applyHex(pair.base.key, v)}
                />
                <ColorField
                  label={pair.on.label}
                  hint={pair.on.hint}
                  value={onVal}
                  onColor={(v) => setColor(pair.on.key, v)}
                  onHex={(v) => applyHex(pair.on.key, v)}
                />

                <div className={styles.contrastRow}>
                  <span
                    className={`${styles.badge} ${
                      level === 'fail'
                        ? styles.badgeFail
                        : level === 'AA-large'
                          ? styles.badgeWarn
                          : styles.badgeOk
                    }`}
                  >
                    Contraste {ratioLabel} · {level === 'fail' ? 'Insuficiente' : level}
                  </span>
                  <Button variant="secondary" size="sm"
                    onClick={() => setColor(pair.on.key, bestOnColor(baseVal))}
                  >
                    Auto texto
                  </Button>
                </div>
              </div>
            </article>
          );
        })}
      </div>
    </section>
  );
};

interface ColorFieldProps {
  label: string;
  hint: string;
  value: string;
  onColor: (v: string) => void;
  onHex: (v: string) => void;
}

const ColorField: React.FC<ColorFieldProps> = ({ label, hint, value, onColor, onHex }) => {
  const [text, setText] = useState(value);
  useEffect(() => setText(value), [value]);

  return (
    <div className={styles.field}>
      <span className={styles.fieldLabel}>
        {label}
        <span className={styles.fieldHint}>{hint}</span>
      </span>
      <span className={styles.inputRow}>
        <input
          type="color"
          className={styles.colorInput}
          value={toColorInput(value)}
          onChange={(e) => onColor(e.target.value)}
          aria-label={`${label} (selector)`}
        />
        <Input
          type="text"
          className={styles.hexInput}
          value={text}
          spellCheck={false}
          onChange={(e) => setText(e.target.value)}
          onBlur={() => onHex(text)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') onHex(text);
          }}
          hideLabel
          label={`${label} (hex)`}
        />
      </span>
    </div>
  );
};

export default ColorSettingsEditor;
