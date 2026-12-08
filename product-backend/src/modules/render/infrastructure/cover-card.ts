const COVER_SECONDS = 2;
const MIN_HOOK_WORDS = 2;
const MAX_HOOK_WORDS = 5;
/** A first sentence this short reads whole on the card instead of being cut. */
const MAX_SENTENCE_WORDS = 8;
/** Words a cut title must not end on: «del juego de» or «una idea y no» reads broken. */
const DANGLING = new Set([
  'a',
  'al',
  'con',
  'de',
  'del',
  'el',
  'en',
  'la',
  'las',
  'lo',
  'los',
  'mi',
  'mis',
  'muy',
  'ni',
  'no',
  'o',
  'para',
  'pero',
  'por',
  'que',
  'se',
  'sin',
  'su',
  'sus',
  'tu',
  'tus',
  'un',
  'una',
  'y',
]);

const words = (text: string) => text.trim().split(/\s+/).filter(Boolean);

/** Drops a leading ¿ or ¡ whose closing mark was cut away. */
const balanceMarks = (title: string): string => {
  let text = title;
  if (text.startsWith('¿') && !text.includes('?')) text = text.slice(1);
  if (text.startsWith('¡') && !text.includes('!')) text = text.slice(1);
  return text.replace(/[,;:]$/, '');
};

/**
 * The title card the video opens on: the whole first sentence when it is
 * short, otherwise its first two to five words without a dangling «de» or an
 * open «¿».
 */
export const coverHook = (scriptText: string): string => {
  const all = words(scriptText);
  if (all.length === 0) {
    return 'Sin titulo';
  }
  const sentence = /^.*?[.?!](?=\s|$)/.exec(scriptText.trim())?.[0];
  if (sentence && words(sentence).length <= MAX_SENTENCE_WORDS) {
    return sentence;
  }
  const cut = all.slice(
    0,
    Math.min(MAX_HOOK_WORDS, Math.max(MIN_HOOK_WORDS, all.length)),
  );
  while (
    cut.length > MIN_HOOK_WORDS &&
    DANGLING.has(cut[cut.length - 1].toLowerCase())
  )
    cut.pop();
  return balanceMarks(cut.join(' '));
};

export const COVER_HOLD_SECONDS = COVER_SECONDS;

/**
 * What the first scene's caption still has to say once the voice read the
 * hook under the cover card: the hook is not shown twice.
 */
export const captionAfterCover = (hook: string, text: string): string => {
  const rest = text.startsWith(hook) ? text.slice(hook.length).trim() : '';
  return rest || text;
};
