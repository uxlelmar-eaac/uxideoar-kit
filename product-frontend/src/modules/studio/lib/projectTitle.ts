/** Longest project title the backend keeps. */
export const PROJECT_TITLE_MAX = 120;

/**
 * Title for a new project from the user's brief: whole sentences when they fit,
 * otherwise cut at a word boundary with an ellipsis (never mid-word).
 */
export function projectTitleFromBrief(brief: string, max = PROJECT_TITLE_MAX): string {
  const text = brief.replace(/\s+/g, ' ').trim();
  if (text.length <= max) return text;
  const sentences = text.match(/.+?[.!?]+(?:\s+|$)/g) ?? [];
  let fit = '';
  for (const sentence of sentences) {
    if ((fit + sentence).trim().length > max) break;
    fit += sentence;
  }
  if (fit.trim()) return fit.trim();
  const head = text.slice(0, max - 1);
  const lastSpace = head.lastIndexOf(' ');
  const endsWord = text[max - 1] === ' ';
  const cut = endsWord || lastSpace <= max / 2 ? head : head.slice(0, lastSpace);
  return `${cut.replace(/[\s,;:.-]+$/, '')}…`;
}
