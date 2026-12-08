import { spawnSync } from 'node:child_process';
import { mkdtempSync, mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  classicSubtitleStyle,
  findSystemStyle,
  SUBTITLE_FONT_CATALOG,
  type SubtitleStyle,
} from '../../../shared/subtitle-style';
import { subtitlesOfStyle } from '../domain/render-subtitles';
import {
  buildFinalPassArgs,
  prepareFontsDir,
  runSubtitleFinalPass,
} from './subtitle-final-pass';

const hasFfmpeg = spawnSync('ffmpeg', ['-version']).status === 0;
const maybe = hasFfmpeg ? describe : describe.skip;

const ffmpeg = (args: string[]) => {
  const result = spawnSync('ffmpeg', args, {
    encoding: 'buffer',
    maxBuffer: 64 * 1024 * 1024,
  });
  if (result.status !== 0)
    throw new Error(result.stderr.toString().slice(-800));
  return result;
};

const run = (command: string, args: readonly string[]) =>
  Promise.resolve(spawnSync(command, [...args]));

const SRT = '1\n00:00:00,000 --> 00:00:01,800\nAñade el énfasis\n';
const W = 360;
const H = 640;

const frames = new Map<string, Buffer>();

/** One RGB pixel of the frame at 0.6 s (decoded once per video). */
const pixel = (
  video: string,
  x: number,
  y: number,
): [number, number, number] => {
  if (!frames.has(video))
    frames.set(
      video,
      ffmpeg([
        '-v',
        'error',
        '-ss',
        '0.6',
        '-i',
        video,
        '-frames:v',
        '1',
        '-f',
        'rawvideo',
        '-pix_fmt',
        'rgb24',
        'pipe:1',
      ]).stdout,
    );
  const raw = frames.get(video)!;
  const at = (y * W + x) * 3;
  return [raw[at], raw[at + 1], raw[at + 2]];
};

maybe('subtitle final pass (real ffmpeg + libass)', () => {
  const dir = mkdtempSync(join(tmpdir(), 'subs-pass-'));
  const base = join(dir, 'base.mp4');

  beforeAll(() => {
    ffmpeg([
      '-y',
      '-f',
      'lavfi',
      '-i',
      `color=c=0x1d4ed8:s=${W}x${H}:d=2:r=30`,
      '-pix_fmt',
      'yuv420p',
      base,
    ]);
  });

  it.each(SUBTITLE_FONT_CATALOG.map(font => font.id))(
    'burns 2 s with the catalog font %s from the job fontsdir',
    async id => {
      const jobDir = join(dir, `font-${id}`);
      mkdirSync(jobDir);
      const classic = classicSubtitleStyle();
      const style: SubtitleStyle = {
        ...classic,
        text: { ...classic.text, font: { source: 'catalog', id } },
      };
      const subtitles = subtitlesOfStyle(style);
      const output = join(jobDir, 'video.mp4');
      await runSubtitleFinalPass(run, {
        jobDirectory: jobDir,
        inputPath: base,
        outputPath: output,
        subtitles,
        srt: SRT,
        canvas: { width: W, height: H },
        quality: null,
      });
      // Same command again with libass debug output, to read which face it picked.
      const fontsDir = await prepareFontsDir(jobDir, subtitles);
      const args = buildFinalPassArgs({
        inputPath: base,
        outputPath: join(jobDir, 'check.mp4'),
        assPath: join(jobDir, 'subtitles.ass'),
        fontsDir,
        quality: null,
      });
      const log = ffmpeg(['-v', 'debug', ...args]).stderr.toString();
      const picked = /fontselect: \([^)]*\) -> ([^,\s]+)/.exec(log)?.[1] ?? '';
      const label = SUBTITLE_FONT_CATALOG.find(font => font.id === id)!.label;
      expect(picked.toLowerCase().replace(/[^a-z]/g, '')).toContain(
        label.toLowerCase().replace(/[^a-z]/g, ''),
      );
    },
  );

  it('draws subtitles above the avatar layer (9:16)', async () => {
    const jobDir = join(dir, 'layers');
    mkdirSync(jobDir);
    // The «avatar»: a red block over the whole lower part of the frame.
    const avatar = join(jobDir, 'video.avatar.mp4');
    ffmpeg([
      '-y',
      '-i',
      base,
      '-vf',
      `drawbox=x=0:y=${H * 0.6}:w=iw:h=ih*0.4:color=red:t=fill`,
      '-pix_fmt',
      'yuv420p',
      avatar,
    ]);
    expect(pixel(avatar, W / 2, Math.round(H * 0.9))[0]).toBeGreaterThan(180);
    const boxed = findSystemStyle('con-caja')!.style;
    const output = join(jobDir, 'video.mp4');
    const burned = await runSubtitleFinalPass(run, {
      jobDirectory: jobDir,
      inputPath: avatar,
      outputPath: output,
      subtitles: subtitlesOfStyle(boxed),
      srt: '1\n00:00:00,000 --> 00:00:01,800\nMMMMMMMMMM\n',
      canvas: { width: W, height: H },
      quality: null,
    });
    expect(burned).toBe(true);
    // Somewhere on the subtitle line the dark box or white text covers the red avatar.
    const row = Array.from({ length: 30 }, (_, step) =>
      pixel(output, W / 2, Math.round(H * 0.93) - 8 - step),
    );
    expect(row.some(([r, g, b]) => !(r > 150 && g < 90 && b < 90))).toBe(true);
    // Away from the text the avatar is untouched.
    expect(pixel(output, 4, Math.round(H * 0.7))[0]).toBeGreaterThan(150);
  });

  it('copies the input when nothing burns', async () => {
    const jobDir = join(dir, 'no-burn');
    mkdirSync(jobDir);
    const burned = await runSubtitleFinalPass(run, {
      jobDirectory: jobDir,
      inputPath: base,
      outputPath: join(jobDir, 'video.mp4'),
      subtitles: subtitlesOfStyle({ ...classicSubtitleStyle(), burn: false }),
      srt: SRT,
      canvas: { width: W, height: H },
      quality: null,
    });
    expect(burned).toBe(false);
  });
});
