import { createHash } from 'node:crypto';
import { splitWords, type SubtitleCue } from '../../../shared/subtitle-style';

/** `{ cueIndex: [wordIndex…] }`: the words drawn with the style's emphasis. */
export type EmphasisMarks = Record<number, number[]>;

const MAX_CUES_PER_CALL = 400;

/** Same cue text, same hash: the AI is not asked (nor paid) again. */
export const emphasisTextHash = (
  cues: readonly Pick<SubtitleCue, 'text'>[],
): string =>
  createHash('sha256')
    .update(cues.map(cue => cue.text.replace(/\s+/g, ' ').trim()).join('\n'))
    .digest('hex');

export const buildEmphasisPrompt = (
  cues: readonly Pick<SubtitleCue, 'text'>[],
  maxPerCue: number,
) => ({
  system:
    'Eres editor de subtítulos para redes. Marca las palabras clave que el espectador debe notar ' +
    `(como mucho ${maxPerCue} por línea, ninguna si la línea no tiene nada importante). ` +
    'Las palabras de cada línea se cuentan desde 0, separadas por espacios. ' +
    'Responde solo con JSON: {"<número de línea>": [índices de palabra]}.',
  user: cues
    .slice(0, MAX_CUES_PER_CALL)
    .map(
      (cue, index) =>
        `${index}: ${splitWords(cue.text)
          .map((word, at) => `${at}=${word}`)
          .join(' ')}`,
    )
    .join('\n'),
});

/** Keeps valid indices only: known lines, words that exist, at most `maxPerCue`, no repeats. */
export const normalizeMarks = (
  raw: unknown,
  cues: readonly Pick<SubtitleCue, 'text'>[],
  maxPerCue = 6,
): EmphasisMarks => {
  const marks: EmphasisMarks = {};
  if (typeof raw !== 'object' || raw === null) return marks;
  for (const [key, value] of Object.entries(raw as Record<string, unknown>)) {
    const cueIndex = Number(key);
    if (
      !Number.isInteger(cueIndex) ||
      cueIndex < 0 ||
      cueIndex >= cues.length ||
      !Array.isArray(value)
    )
      continue;
    const words = splitWords(cues[cueIndex].text).length;
    const kept = [
      ...new Set(
        value.filter(
          (index): index is number =>
            Number.isInteger(index) && index >= 0 && index < words,
        ),
      ),
    ]
      .sort((a, b) => a - b)
      .slice(0, maxPerCue);
    if (kept.length > 0) marks[cueIndex] = kept;
  }
  return marks;
};

/** The model's reply: the first JSON object in it, cleaned against the cues. */
export const parseEmphasisReply = (
  reply: string,
  cues: readonly Pick<SubtitleCue, 'text'>[],
  maxPerCue: number,
): EmphasisMarks => {
  const start = reply.indexOf('{');
  const end = reply.lastIndexOf('}');
  if (start < 0 || end <= start) return {};
  try {
    return normalizeMarks(
      JSON.parse(reply.slice(start, end + 1)),
      cues,
      maxPerCue,
    );
  } catch {
    return {};
  }
};

/** Stored marks back, shape-checked only (the cue text may have changed since). */
export const marksFromJson = (raw: unknown): EmphasisMarks => {
  const marks: EmphasisMarks = {};
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw))
    return marks;
  for (const [key, value] of Object.entries(raw as Record<string, unknown>)) {
    const cueIndex = Number(key);
    if (!Number.isInteger(cueIndex) || cueIndex < 0 || !Array.isArray(value))
      continue;
    const kept = value.filter(
      (index): index is number => Number.isInteger(index) && index >= 0,
    );
    if (kept.length > 0) marks[cueIndex] = kept;
  }
  return marks;
};
