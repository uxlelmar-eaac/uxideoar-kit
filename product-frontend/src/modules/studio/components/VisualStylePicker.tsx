import { useRef, type CSSProperties, type KeyboardEvent } from 'react';
import { VISUAL_STYLES, type VisualStyleChoice } from '../lib/visualStyles';
import type { RenderLookId } from './LookPicker';
import styles from '../styles/VisualStylePicker.module.css';

const COPY = {
  legend: 'Estilo visual',
  none: 'Ninguno',
  noneHint: 'Imagen sin tratamiento extra.',
  needsImages: 'Requiere imágenes generadas',
  lookColourReplaced: 'El estilo visual reemplaza el color del look.',
  needsImagesHint:
    'Este estilo necesita imágenes generadas; sin proveedor de imágenes solo verás el fondo y la tipografía del estilo.',
};

/** Looks that bring their own colour grade, which a visual style replaces. */
const COLOURED_LOOKS: ReadonlySet<RenderLookId> = new Set(['mono', 'calido']);

const OPTIONS = [
  { id: null, label: COPY.none, hint: COPY.noneHint, swatch: undefined, requiresImages: false },
  ...VISUAL_STYLES,
];

/**
 * Picks the aesthetic of the whole video: how scene images are drawn, how
 * the frame is treated and how subtitles read. Arrow keys move the choice,
 * as in any radio group.
 */
export default function VisualStylePicker({
  visualStyleId,
  onChange,
  lookId,
  disabled = false,
}: {
  visualStyleId: VisualStyleChoice;
  onChange: (visualStyleId: VisualStyleChoice) => void;
  lookId: RenderLookId;
  disabled?: boolean;
}) {
  const optionRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const selectedIndex = Math.max(
    0,
    OPTIONS.findIndex(option => option.id === visualStyleId),
  );
  const selected = OPTIONS[selectedIndex];

  const moveSelection = (event: KeyboardEvent<HTMLDivElement>) => {
    const step =
      event.key === 'ArrowRight' || event.key === 'ArrowDown'
        ? 1
        : event.key === 'ArrowLeft' || event.key === 'ArrowUp'
          ? -1
          : 0;
    if (step === 0 || disabled) return;
    event.preventDefault();
    const next = (selectedIndex + step + OPTIONS.length) % OPTIONS.length;
    onChange(OPTIONS[next].id);
    optionRefs.current[next]?.focus();
  };

  return (
    <div className={styles.group}>
      <span className={styles.legend} id="visual-style-legend">
        {COPY.legend}
      </span>
      <div
        aria-labelledby="visual-style-legend"
        className={styles.grid}
        onKeyDown={moveSelection}
        role="radiogroup"
      >
        {OPTIONS.map((option, index) => {
          const isSelected = index === selectedIndex;
          return (
            <button
              aria-checked={isSelected}
              className={styles.option}
              disabled={disabled}
              key={option.id ?? 'none'}
              onClick={() => onChange(option.id)}
              ref={element => {
                optionRefs.current[index] = element;
              }}
              role="radio"
              tabIndex={isSelected ? 0 : -1}
              title={option.hint}
              type="button"
            >
              <span
                aria-hidden="true"
                className={styles.swatch}
                style={option.swatch ? ({ '--swatch': option.swatch } as CSSProperties) : undefined}
              />
              <span className={styles.name}>{option.label}</span>
              {option.requiresImages && (
                <span className={styles.needsImages}>{COPY.needsImages}</span>
              )}
            </button>
          );
        })}
      </div>
      {selected.id !== null && <p className={styles.hint}>{selected.hint}</p>}
      {selected.id !== null && COLOURED_LOOKS.has(lookId) && (
        <p className={styles.hint}>{COPY.lookColourReplaced}</p>
      )}
      {selected.requiresImages && <p className={styles.hint}>{COPY.needsImagesHint}</p>}
    </div>
  );
}
