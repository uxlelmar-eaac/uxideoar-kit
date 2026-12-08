import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { subtitleCuesOf } from './render-subtitle-cues';

describe('subtitleCuesOf', () => {
  let directory: string;
  beforeEach(async () => {
    directory = await mkdtemp(join(tmpdir(), 'subtitle-cues-'));
  });
  afterEach(() => rm(directory, { recursive: true, force: true }));

  it('gives the preview the word timings the burn uses', async () => {
    const srt = join(directory, 'subtitles.srt');
    await writeFile(
      srt,
      '1\n00:00:00,000 --> 00:00:01,000\nHola mundo\n\n2\n00:00:01,000 --> 00:00:02,000\nAdiós\n',
    );
    const words = [
      { text: 'Hola', startMs: 0, endMs: 200 },
      { text: 'mundo', startMs: 200, endMs: 1000 },
    ];
    await writeFile(
      join(directory, 'subtitles.words.json'),
      JSON.stringify([
        { startMs: 0, endMs: 1000, text: 'Hola mundo', words },
        { startMs: 900, endMs: 2000, text: 'Adiós', words: [] },
      ]),
    );
    const cues = await subtitleCuesOf(srt);
    expect(cues).toHaveLength(2);
    expect(cues[0].words).toEqual(words);
    // Times moved by an edit: the saved words no longer apply.
    expect(cues[1].words).toBeNull();
  });
});
