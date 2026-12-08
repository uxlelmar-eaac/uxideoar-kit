import { existsSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { RenderJobRepository } from '../infrastructure/render-job.repository';
import { classicSubtitles } from '../domain/render-subtitles';
import { RenderVideoLayers, type VideoLayer } from './render-video-layers';

const ffmpegCalls: string[][] = [];

jest.mock('../infrastructure/process-runner', () => ({
  runProcessWithSpawn: jest.fn((_command: string, args: string[]) => {
    ffmpegCalls.push(args);
    const input = args[args.indexOf('-i') + 1];
    const output = args[args.length - 1];
    writeFileSync(output, `${readFileSync(input, 'utf8')}+subs`);
    return Promise.resolve();
  }),
}));

const SRT = '1\n00:00:00,000 --> 00:00:02,000\nHola mundo\n';

describe('RenderVideoLayers', () => {
  let dir: string;
  let updateVideoArtifactMeta: jest.Mock;
  let layers: RenderVideoLayers;
  const video = () => join(dir, 'video.mp4');
  const read = (name: string) => readFileSync(join(dir, name), 'utf8');

  beforeEach(() => {
    ffmpegCalls.length = 0;
    dir = mkdtempSync(join(tmpdir(), 'layers-'));
    writeFileSync(join(dir, 'video.mp4'), 'base+subs');
    writeFileSync(join(dir, 'subtitles.srt'), SRT);
    updateVideoArtifactMeta = jest.fn(() => Promise.resolve());
    layers = new RenderVideoLayers({
      updateVideoArtifactMeta,
      findById: jest.fn(() =>
        Promise.resolve({
          id: 'job',
          source: {
            templateId: 'vertical-reel',
            captionStyle: classicSubtitles(),
          },
        }),
      ),
    } as unknown as RenderJobRepository);
  });

  it('leaves older jobs (no clean base) to the re-render path', async () => {
    await expect(layers.reburnFromBase('job', video())).resolves.toBe(false);
    expect(ffmpegCalls).toHaveLength(0);
  });

  it('burns the subtitles again over the clean base, never over burned ones', async () => {
    writeFileSync(join(dir, 'video.base.mp4'), 'base');

    await expect(layers.reburnFromBase('job', video())).resolves.toBe(true);

    expect(read('video.mp4')).toBe('base+subs');
    expect(read('subtitles.ass')).toContain('Hola');
    const filter = ffmpegCalls[0][ffmpegCalls[0].indexOf('-vf') + 1];
    expect(filter).toContain('subtitles.ass');
    expect(filter).toContain('fontsdir=');
    expect(updateVideoArtifactMeta).toHaveBeenCalledWith(
      'job',
      expect.objectContaining({ byteSize: 9 }),
    );
  });

  it('puts subtitles above the avatar: the layer composes over the base, subtitles go last', async () => {
    writeFileSync(join(dir, 'video.base.mp4'), 'base');
    writeFileSync(join(dir, 'video.original.mp4'), 'base+subs');
    const layer: VideoLayer = {
      reapply: jest.fn(async () => {
        const source = await layers.layerSourceOf(video());
        writeFileSync(
          join(dir, 'video.avatar.mp4'),
          `${readFileSync(source, 'utf8')}+avatar`,
        );
        await layers.finishLayered(
          'job',
          join(dir, 'video.avatar.mp4'),
          video(),
        );
        return true;
      }),
      carryOver: jest.fn(() => Promise.resolve()),
    };
    layers.register(layer);

    await layers.reburnFromBase('job', video());

    expect(read('video.mp4')).toBe('base+avatar+subs');
    expect(read('video.original.mp4')).toBe('base+subs');
    expect(existsSync(join(dir, 'video.mp4.subs.mp4'))).toBe(false);
  });

  it('copies the composed layer as is for older jobs', async () => {
    writeFileSync(join(dir, 'video.avatar.mp4'), 'base+subs+avatar');
    await expect(layers.layerSourceOf(video())).resolves.toBe(video());
    await layers.finishLayered('job', join(dir, 'video.avatar.mp4'), video());
    expect(read('video.mp4')).toBe('base+subs+avatar');
    expect(ffmpegCalls).toHaveLength(0);
  });

  it('keeps going when a layer cannot carry over', async () => {
    layers.register({
      reapply: () => Promise.resolve(false),
      carryOver: () => Promise.reject(new Error('gone')),
    });

    await expect(layers.carryOver('a', 'b')).resolves.toBeUndefined();
  });
});
