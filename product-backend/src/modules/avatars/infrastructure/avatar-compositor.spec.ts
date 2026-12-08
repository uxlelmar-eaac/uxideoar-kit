import { execFileSync, spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { planStopMotion } from '../domain/stop-motion.plan';
import { composeOverlay, copyShots } from './avatar-compositor';
import { placementBox } from './avatar-overlay.ffmpeg';
import { mouthTrackOf, probeVideo } from './stop-motion.audio';

const hasFfmpeg = spawnSync('ffmpeg', ['-version']).status === 0;
const maybe = hasFfmpeg ? describe : describe.skip;

const ff = (...args: string[]): void => {
  execFileSync('ffmpeg', ['-y', '-v', 'error', ...args]);
};

/** RGB of one pixel of the frame at `seconds`. */
const pixel = (
  video: string,
  seconds: number,
  x: number,
  y: number,
): number[] => {
  const raw = execFileSync('ffmpeg', [
    '-v',
    'error',
    '-ss',
    String(seconds),
    '-i',
    video,
    '-frames:v',
    '1',
    '-vf',
    `format=rgb24,crop=1:1:${x}:${y}`,
    '-f',
    'rawvideo',
    '-pix_fmt',
    'rgb24',
    'pipe:1',
  ]);
  return [...raw];
};

const near = (a: number[], b: number[], tolerance = 24): boolean =>
  a.every((value, index) => Math.abs(value - b[index]) <= tolerance);

maybe('avatar compositor (FFmpeg)', () => {
  let dir: string;

  beforeAll(() => {
    dir = mkdtempSync(join(tmpdir(), 'avatar-compose-'));
    // 2 s grey video with a tone in the second half, in both formats.
    for (const [name, size] of [
      ['v916', '360x640'],
      ['v169', '640x360'],
    ]) {
      ff(
        '-f',
        'lavfi',
        '-i',
        `color=c=0x808080:s=${size}:r=24:d=2`,
        '-f',
        'lavfi',
        '-i',
        'sine=f=220:d=1',
        '-af',
        'adelay=1000|1000,apad',
        '-t',
        '2',
        '-c:v',
        'libx264',
        '-pix_fmt',
        'yuv420p',
        '-c:a',
        'aac',
        '-shortest',
        join(dir, `${name}.mp4`),
      );
    }
    // Shots: a red disc on a fully transparent square, a green one for mouths.
    for (const [slot, colour] of [
      ['frontal', 'red'],
      ['mouth_A', 'red'],
      ['mouth_C', 'green'],
    ]) {
      ff(
        '-f',
        'lavfi',
        '-i',
        'color=c=black@0.0:s=200x200,format=rgba',
        '-vf',
        `geq=r='if(lt(hypot(X-100,Y-100),60),${colour === 'red' ? 255 : 0},0)':g='if(lt(hypot(X-100,Y-100),60),${colour === 'green' ? 255 : 0},0)':b=0:a='if(lt(hypot(X-100,Y-100),60),255,0)'`,
        '-frames:v',
        '1',
        join(dir, `${slot}.png`),
      );
    }
  }, 60_000);

  afterAll(() => rmSync(dir, { recursive: true, force: true }));

  it.each([
    ['v916', 360, 640],
    ['v169', 640, 360],
  ])(
    'keeps the exact duration, the alpha and no frame in %s',
    async (name, width, height) => {
      const base = join(dir, `${name}.mp4`);
      const probe = await probeVideo(base);
      const track = await mouthTrackOf(base, probe, 12);
      const plan = planStopMotion({
        duration: probe.duration,
        visemes: track.visemes,
        approved: new Set(['frontal', 'mouth_A', 'mouth_C']),
        segments: [],
      });
      const shotsDir = join(dir, `${name}-shots`);
      await copyShots(plan, slot => join(dir, `${slot}.png`), shotsDir);
      const output = join(dir, `${name}.avatar.mp4`);

      await composeOverlay({
        basePath: base,
        outputPath: output,
        shotsDir,
        plan,
        probe,
        placement: 'corner-br',
        scale: 1,
        jitter: false,
      });

      const result = await probeVideo(output);
      expect(Math.abs(result.duration - probe.duration)).toBeLessThan(0.1);
      expect(result).toMatchObject({ width, height, hasAudio: true });
      const box = placementBox('corner-br', 1, width, height);
      const left = Math.round(width - box.height - 0.03 * width);
      const top = height - box.height;
      const centre = [left + box.height / 2, top + box.height / 2].map(
        Math.round,
      );
      // Silent first half: closed mouth (red) in the middle of the box.
      expect(
        near(pixel(output, 0.3, centre[0], centre[1]), [255, 0, 0], 60),
      ).toBe(true);
      // Transparent corners of the shot leave the grey video untouched: no frame.
      expect(near(pixel(output, 0.3, left + 3, top + 3), [128, 128, 128])).toBe(
        true,
      );
      expect(
        near(
          pixel(output, 0.3, left + box.height - 4, top + 3),
          [128, 128, 128],
        ),
      ).toBe(true);
      // Outside the box nothing changes.
      expect(near(pixel(output, 0.3, 5, 5), [128, 128, 128])).toBe(true);
      // The voice opens the mouth at some point in the second half.
      expect(track.source).toBe('energy');
      expect(track.visemes.slice(14).some(shape => shape !== 'X')).toBe(true);
    },
    60_000,
  );

  it.each(['corner-bl', 'pip', 'lower-third', 'full'] as const)(
    'composes %s with the wobble on',
    async placement => {
      const base = join(dir, 'v169.mp4');
      const probe = await probeVideo(base);
      const plan = planStopMotion({
        duration: probe.duration,
        visemes: [],
        approved: new Set(['frontal', 'mouth_A']),
        segments: [],
      });
      const shotsDir = join(dir, `${placement}-shots`);
      await copyShots(plan, slot => join(dir, `${slot}.png`), shotsDir);
      const output = join(dir, `${placement}.mp4`);

      await composeOverlay({
        basePath: base,
        outputPath: output,
        shotsDir,
        plan,
        probe,
        placement,
        scale: 1.2,
        jitter: true,
      });

      expect(
        Math.abs((await probeVideo(output)).duration - probe.duration),
      ).toBeLessThan(0.1);
    },
    60_000,
  );
});
