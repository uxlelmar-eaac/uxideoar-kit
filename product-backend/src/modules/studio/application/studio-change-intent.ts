/** Typed natural-language change intents for the same studio project. */

export type StudioChangeIntent =
  | 'shorter'
  | 'change_music'
  | 'another_version'
  | 'more_pace'
  | 'change_ending';

const SHORTER_RE =
  /\b(mas\s+corto|hazlo\s+corto|acorta|acortar|shorter|make\s+it\s+shorter|too\s+long)\b/i;

const CHANGE_MUSIC_RE =
  /\b(cambia\s+la\s+musica|otra\s+musica|change\s+(the\s+)?music|different\s+music|new\s+music)\b/i;

const ANOTHER_VERSION_RE =
  /\b(otra\s+version|de\s+nuevo|otra\s+vez|another\s+version|try\s+again|regenerate|nueva\s+version)\b/i;

const MORE_PACE_RE =
  /\b(mas\s+ritmo|dale\s+mas\s+ritmo|mas\s+rapido|faster\s+pace|more\s+pace|more\s+rhythm|pick\s+up\s+the\s+pace)\b/i;

const CHANGE_ENDING_RE =
  /\b(cambia\s+el\s+final|otro\s+final|change\s+(the\s+)?ending|different\s+ending|new\s+ending)\b/i;

/** Delivery artifacts cleared for music / version / pace retries. */
export const DELIVERY_READY_KEYS = ['out/final.mp4', 'cover.png'] as const;

/** Script + downstream cleared when asking for a shorter cut or new ending. */
export const SHORTER_READY_KEYS = [
  'script.md',
  'scenes.json',
  ...DELIVERY_READY_KEYS,
] as const;

/** Pace keeps the script; rebuilds scenes and delivery. */
export const PACE_READY_KEYS = ['scenes.json', ...DELIVERY_READY_KEYS] as const;

export const SHORTER_DURATION_SECONDS = 30;

/** Fold accents so Spanish phrases match ASCII patterns (R-22). */
function foldDiacritics(text: string): string {
  return text.normalize('NFD').replace(/\p{M}/gu, '');
}

export function parseChangeIntent(text: string): StudioChangeIntent | null {
  const trimmed = foldDiacritics(text.trim());
  if (!trimmed) return null;
  // Specific intents before broader "otra version".
  if (CHANGE_MUSIC_RE.test(trimmed)) return 'change_music';
  if (MORE_PACE_RE.test(trimmed)) return 'more_pace';
  if (CHANGE_ENDING_RE.test(trimmed)) return 'change_ending';
  if (SHORTER_RE.test(trimmed)) return 'shorter';
  if (ANOTHER_VERSION_RE.test(trimmed)) return 'another_version';
  return null;
}

export function readyKeysForIntent(
  intent: StudioChangeIntent,
): readonly string[] {
  if (intent === 'shorter' || intent === 'change_ending') {
    return SHORTER_READY_KEYS;
  }
  if (intent === 'more_pace') return PACE_READY_KEYS;
  return DELIVERY_READY_KEYS;
}

export function toolNameForIntent(intent: StudioChangeIntent): string {
  if (intent === 'shorter') return 'reconfigure_shorter';
  if (intent === 'change_music') return 'reconfigure_music';
  if (intent === 'more_pace') return 'reconfigure_pace';
  if (intent === 'change_ending') return 'reconfigure_ending';
  return 'reconfigure_version';
}
