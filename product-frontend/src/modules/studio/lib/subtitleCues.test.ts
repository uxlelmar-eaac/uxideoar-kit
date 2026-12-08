import { describe, expect, it } from 'vitest';
import { formatSrt, parseSrt, updateCueText } from './subtitleCues';

const SAMPLE = `1
00:00:00,000 --> 00:00:03,000
Hola mundo

2
00:00:03,000 --> 00:00:06,000
Second cue
`;

describe('subtitleCues', () => {
  it('parses and formats SubRip round-trip', () => {
    const cues = parseSrt(SAMPLE);
    expect(cues).toHaveLength(2);
    expect(cues[0].text).toBe('Hola mundo');
    expect(formatSrt(cues)).toContain('Second cue');
  });

  it('updates cue text by index', () => {
    const cues = updateCueText(parseSrt(SAMPLE), 1, 'Nuevo');
    expect(cues[0].text).toBe('Nuevo');
    expect(cues[1].text).toBe('Second cue');
  });
});
