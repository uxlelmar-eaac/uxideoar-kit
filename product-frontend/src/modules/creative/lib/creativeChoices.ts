import type { Vertical, VideoTemplate } from '../api/creative.api';

/** Templates for a niche: the recommended ones first, in the niche's order. */
export function templatesFor(
  vertical: Vertical | undefined,
  templates: readonly VideoTemplate[],
): Array<VideoTemplate & { recommended: boolean }> {
  const order = vertical?.recommendedTemplates ?? [];
  const rank = (template: VideoTemplate) => {
    const index = order.indexOf(template.id);
    return index === -1 ? order.length + 1 : index;
  };
  return [...templates]
    .sort((a, b) => rank(a) - rank(b))
    .map((template) => ({ ...template, recommended: order.includes(template.id) }));
}

/** «45 s», «5 min», «2 min 30 s». */
export function durationLabel(seconds: number): string {
  if (seconds < 60) return `${seconds} s`;
  const minutes = Math.floor(seconds / 60);
  const rest = seconds % 60;
  return rest === 0 ? `${minutes} min` : `${minutes} min ${rest} s`;
}

/** `[1]`, `[2, 3]` marks of a script, as the source numbers they cite. */
export function citedNumbers(text: string): number[] {
  const found = new Set<number>();
  for (const match of text.matchAll(/\[(\d+(?:\s*,\s*\d+)*)\]/g)) {
    for (const part of match[1].split(',')) found.add(Number(part.trim()));
  }
  return [...found].filter((value) => value > 0).sort((a, b) => a - b);
}
