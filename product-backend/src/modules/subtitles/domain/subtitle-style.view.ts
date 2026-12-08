import type { SubtitleStyle as SubtitleStyleRow } from '@prisma/client';
import {
  parseSubtitleStyle,
  classicSubtitleStyle,
  type SubtitleStyle,
} from '../../../shared/subtitle-style';

export const SUBTITLE_STYLE_NAME_MAX = 80;

export interface SubtitleStyleView {
  readonly id: string;
  readonly name: string;
  readonly style: SubtitleStyle;
  /** `system`: shared and read-only (edits make a personal copy). */
  readonly kind: 'system' | 'custom';
  readonly systemKey: string | null;
  /** Personal copy of this system style (can go back to it with reset). */
  readonly baseSystemKey: string | null;
  readonly folderId: string | null;
  readonly archived: boolean;
  /** Videos of the user that use it (main style or a range). */
  readonly usage: number;
  readonly updatedAt: string;
}

/** The stored JSON as a v2 style; a broken row reads as Clásico instead of failing the list. */
export const styleOfRow = (
  row: Pick<SubtitleStyleRow, 'style'>,
): SubtitleStyle => parseSubtitleStyle(row.style) ?? classicSubtitleStyle();

export const toStyleView = (
  row: SubtitleStyleRow,
  usage = 0,
): SubtitleStyleView => ({
  id: row.id,
  name: row.name,
  style: styleOfRow(row),
  kind: row.systemKey ? 'system' : 'custom',
  systemKey: row.systemKey,
  baseSystemKey: row.baseSystemKey,
  folderId: row.folderId,
  archived: row.archivedAt !== null,
  usage,
  updatedAt: row.updatedAt.toISOString(),
});
