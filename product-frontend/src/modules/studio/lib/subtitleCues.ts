export interface SubtitleCue {
  readonly index: number;
  readonly start: string;
  readonly end: string;
  readonly text: string;
}

const BLOCK_RE =
  /(\d+)\s*\n(\d{2}:\d{2}:\d{2},\d{3})\s*-->\s*(\d{2}:\d{2}:\d{2},\d{3})\s*\n([\s\S]*?)(?=\n\n|\n*$)/g;

/** Parse SubRip into editable cues (best-effort for engine-generated SRT). */
export function parseSrt(srt: string): SubtitleCue[] {
  const cues: SubtitleCue[] = [];
  const normalized = srt.replace(/\r\n/g, '\n').trim();
  if (!normalized) return cues;
  let match: RegExpExecArray | null;
  const re = new RegExp(BLOCK_RE.source, 'g');
  while ((match = re.exec(`${normalized}\n\n`)) !== null) {
    cues.push({
      index: Number(match[1]),
      start: match[2],
      end: match[3],
      text: match[4].replace(/\n+$/g, '').trim(),
    });
  }
  return cues;
}

export function formatSrt(cues: readonly SubtitleCue[]): string {
  return (
    cues
      .map(
        (cue, i) =>
          `${i + 1}\n${cue.start} --> ${cue.end}\n${cue.text.trim()}\n`,
      )
      .join('\n') + '\n'
  );
}

export function updateCueText(
  cues: readonly SubtitleCue[],
  index: number,
  text: string,
): SubtitleCue[] {
  return cues.map((cue) =>
    cue.index === index ? { ...cue, text } : cue,
  );
}
