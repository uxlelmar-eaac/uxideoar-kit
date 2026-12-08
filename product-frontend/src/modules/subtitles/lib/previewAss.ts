/**
 * The preview .ass: built in the browser by the same shared generator the
 * render uses, so the editor and the MP4 draw the same thing (JASSUB = libass).
 */
import {
  buildAss,
  createFontResolver,
  facesUsed,
  findCatalogFont,
  FALLBACK_FONT_ID,
  type AssCanvas,
  type ResolvedFace,
  type SubtitleCue,
  type SubtitleRange,
  type SubtitleStyle,
  type TextMeasurer,
} from '@/shared/subtitle-style';
import type { UserFontView } from '../api/subtitles.api';

export type PreviewFormat = '9:16' | '16:9' | '1:1' | '4:5';

export const PREVIEW_FORMATS: readonly PreviewFormat[] = ['9:16', '16:9', '1:1'];

export const PREVIEW_CANVAS: Record<PreviewFormat, AssCanvas> = {
  '9:16': { width: 1080, height: 1920 },
  '16:9': { width: 1920, height: 1080 },
  '1:1': { width: 1080, height: 1080 },
  '4:5': { width: 1080, height: 1350 },
};

const TEMPLATE_FORMAT: Record<string, PreviewFormat> = {
  'explainer-horizontal': '16:9',
  'vertical-reel': '9:16',
  'quote-card': '1:1',
  'feed-portrait': '4:5',
};

/** Frame of a render template (vertical when unknown). */
export const formatOfTemplate = (templateId: string | null | undefined): PreviewFormat =>
  (templateId && TEMPLATE_FORMAT[templateId]) || '9:16';

/** Cues `[from, from + count)` as a preview window: start and length in ms. */
export const cueWindow = (
  cues: readonly SubtitleCue[],
  from: number,
  count = 4,
): { fromMs: number; loopMs: number } => {
  const first = cues[Math.max(0, Math.min(from, cues.length - 1))];
  const last = cues[Math.min(cues.length - 1, from + count - 1)];
  if (!first || !last) return { fromMs: 0, loopMs: 1000 };
  return { fromMs: Math.max(0, first.startMs - 200), loopMs: last.endMs - first.startMs + 700 };
};

const cueOf = (text: string, startMs: number, wordMs = 380): SubtitleCue => {
  const words = text.split(' ').map((word, index) => ({
    text: word,
    startMs: startMs + index * wordMs,
    endMs: startMs + (index + 1) * wordMs,
  }));
  return { text, startMs, endMs: words[words.length - 1].endMs, words };
};

/** Example sentence of the gallery and the editor (Spanish letters on purpose). */
export const SAMPLE_CUES: readonly SubtitleCue[] = [
  cueOf('Así se verán tus subtítulos en el video', 0),
  cueOf('¡Añade énfasis a las palabras clave!', 3300),
];
export const SAMPLE_EMPHASIS: Record<number, number[]> = { 0: [4], 1: [4] };
export const SAMPLE_LOOP_MS = 6400;

export const loopMsOf = (cues: readonly SubtitleCue[]): number =>
  Math.max(1000, ...cues.map(cue => cue.endMs)) + 500;

export interface PreviewInput {
  styles: Record<string, SubtitleStyle>;
  mainStyleId: string;
  format: PreviewFormat;
  cues?: readonly SubtitleCue[];
  ranges?: readonly SubtitleRange[];
  emphasis?: Record<number, readonly number[]>;
  userFonts?: readonly UserFontView[];
  kitFontFamily?: string | null;
  /** Real widths for boxes and pills (`usePreviewMeasurer`); the estimate without it. */
  measure?: TextMeasurer;
}

export interface PreviewAss {
  ass: string;
  faces: ResolvedFace[];
  /** True when a style asked for a font that is gone and DejaVu Sans stands in. */
  fellBack: boolean;
}

export function previewAss(input: PreviewInput): PreviewAss {
  const resolveFont = createFontResolver({
    userFonts: input.userFonts ?? [],
    kitFontFamily: input.kitFontFamily ?? null,
  });
  const cues = input.cues ?? SAMPLE_CUES;
  const ass = buildAss({
    canvas: PREVIEW_CANVAS[input.format],
    cues,
    styles: input.styles,
    mainStyleId: input.mainStyleId,
    ranges: input.ranges ?? [],
    emphasis: input.emphasis ?? (input.cues ? {} : SAMPLE_EMPHASIS),
    resolveFont,
    measure: input.measure,
  });
  const faces = facesUsed(Object.values(input.styles), resolveFont);
  return { ass, faces, fellBack: faces.some(face => face.fellBack) };
}

/** URL the browser loads a catalog face from (public, through the `/backend` proxy). */
export const catalogFontUrl = (file: string): string => `/backend/subtitle-fonts/catalog/${file}`;

/** Path of a user font file; fetched with the session (see `fetchFontBytes`). */
export const userFontPath = (id: string): string => `/subtitle-fonts/${id}/file`;

/** DejaVu Sans regular, the default face of the preview. */
export const fallbackFontUrl = (): string =>
  catalogFontUrl(findCatalogFont(FALLBACK_FONT_ID)!.faces[0].file);

export interface FontSources {
  /** Absolute catalog URLs (the worker fetches them). */
  catalog: string[];
  /** User font ids (their bytes need the session cookie). */
  user: string[];
}

export function fontSourcesOf(faces: readonly ResolvedFace[], origin: string): FontSources {
  const catalog = new Set<string>([new URL(fallbackFontUrl(), origin).href]);
  const user = new Set<string>();
  for (const face of faces) {
    if (face.source === 'catalog') catalog.add(new URL(catalogFontUrl(face.file), origin).href);
    else user.add(face.file);
  }
  return { catalog: [...catalog], user: [...user] };
}
