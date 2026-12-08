import type { SubtitleStyle } from '@/shared/subtitle-style';

type Groups = Omit<SubtitleStyle, 'version' | 'burn'>;
export type StyleGroup = keyof Groups;

/** A copy of the style with one field of one group changed. */
export const setStyleField = <G extends StyleGroup, K extends keyof SubtitleStyle[G]>(
  style: SubtitleStyle,
  group: G,
  key: K,
  value: SubtitleStyle[G][K],
): SubtitleStyle => ({ ...style, [group]: { ...style[group], [key]: value } });

export const UNDO_LIMIT = 50;

export interface UndoState<T> {
  past: T[];
  present: T;
}

export const undoStart = <T>(value: T): UndoState<T> => ({ past: [], present: value });

export const undoPush = <T>(state: UndoState<T>, next: T): UndoState<T> =>
  next === state.present
    ? state
    : { past: [...state.past, state.present].slice(-UNDO_LIMIT), present: next };

export const undoBack = <T>(state: UndoState<T>): UndoState<T> =>
  state.past.length === 0
    ? state
    : { past: state.past.slice(0, -1), present: state.past[state.past.length - 1] };

/** Rough share of the frame height a block takes (warns past one third in 9:16). */
export const blockHeightShare = (
  style: SubtitleStyle,
  canvas: { width: number; height: number },
): number => {
  const fontSize =
    Math.min(canvas.width, canvas.height) * 0.05 * style.text.sizeScale * (style.text.scaleY / 100);
  const lines =
    style.chunking.mode === 'line' || style.chunking.mode === 'count' ? style.chunking.maxLines : 1;
  const box = style.box.mode === 'none' ? 0 : 2 * style.box.paddingY;
  return (lines * fontSize * 1.2 * style.text.lineSpacing + box * fontSize) / canvas.height;
};
