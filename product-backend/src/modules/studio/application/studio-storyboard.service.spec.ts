import { BadGatewayException, ServiceUnavailableException } from '@nestjs/common';
import { StudioStoryboardService } from './studio-storyboard.service';

const buildProjects = () => ({
  get: jest.fn(async () => ({
    project: { brief: 'cómo ahorrar agua', title: 'Agua', formatId: 'tiktok' },
  })),
  getArtifactText: jest.fn(async () => 'Uno.\n\nDos.\n\nTres.'),
  upsertArtifact: jest.fn(async () => undefined),
});

describe('StudioStoryboardService', () => {
  it('paints every scene in the video frame and saves scenes.json', async () => {
    const projects = buildProjects();
    let nextId = 100;
    const images = { generate: jest.fn(async () => ({ id: (nextId += 1) })) };
    const service = new StudioStoryboardService(projects as never, images as never);

    const result = await service.build(1, 'p1', {});

    expect(result.scenes.map((scene) => scene.backgroundId)).toEqual([101, 102, 103]);
    expect(result.generatedCount).toBe(3);
    expect(result.notice).toBeNull();
    expect(images.generate).toHaveBeenCalledWith(1, expect.stringContaining('ahorrar agua'), 'portrait');
    expect(projects.upsertArtifact).toHaveBeenCalledWith(1, 'p1', {
      readyKey: 'scenes.json',
      kind: 'json',
      textContent: JSON.stringify(result.scenes),
    });
  });

  it('keeps stills the user already chose', async () => {
    const images = { generate: jest.fn(async () => ({ id: 9 })) };
    const service = new StudioStoryboardService(buildProjects() as never, images as never);

    const result = await service.build(1, 'p1', {
      scenes: [{ text: 'Uno', backgroundId: 5 }, { text: 'Dos' }],
    });

    expect(result.scenes).toEqual([
      { text: 'Uno', backgroundId: 5 },
      { text: 'Dos', backgroundId: 9, history: [9] },
    ]);
    expect(images.generate).toHaveBeenCalledTimes(1);
  });

  it('repaints every scene in mode all and keeps scene settings', async () => {
    let nextId = 20;
    const images = { generate: jest.fn(async () => ({ id: (nextId += 1) })) };
    const service = new StudioStoryboardService(buildProjects() as never, images as never);

    const result = await service.build(1, 'p1', {
      mode: 'all',
      scenes: [
        {
          id: 'a',
          text: 'Uno',
          imagePrompt: 'un faro de noche',
          backgroundId: 5,
          history: [5],
          motion: 'panLeft',
          transition: 'cut',
          textPosition: 'top',
          durationSeconds: 4,
        },
        { text: 'Dos' },
      ],
    });

    expect(images.generate).toHaveBeenCalledTimes(2);
    expect(images.generate).toHaveBeenCalledWith(1, expect.stringContaining('un faro de noche'), 'portrait');
    expect(result.scenes[0]).toEqual({
      id: 'a',
      text: 'Uno',
      imagePrompt: 'un faro de noche',
      backgroundId: 21,
      history: [5, 21],
      motion: 'panLeft',
      transition: 'cut',
      textPosition: 'top',
      durationSeconds: 4,
    });
  });

  it('generates scene image variants in the project orientation', async () => {
    let nextId = 0;
    const images = { generate: jest.fn(async () => ({ id: (nextId += 1) })) };
    const service = new StudioStoryboardService(buildProjects() as never, images as never);

    const result = await service.sceneImages(1, 'p1', { text: 'Una gota', count: 3 });

    expect(result.assets.map((asset) => asset.id)).toEqual([1, 2, 3]);
    expect(result.failedCount).toBe(0);
    expect(images.generate).toHaveBeenCalledWith(1, expect.stringContaining('No text'), 'portrait');
    expect(images.generate).toHaveBeenCalledWith(1, expect.stringContaining('ahorrar agua'), 'portrait');
  });

  it('caps variants and throws when every variant fails', async () => {
    const images = {
      generate: jest.fn(async () => {
        throw new BadGatewayException('refused');
      }),
    };
    const service = new StudioStoryboardService(buildProjects() as never, images as never);

    await expect(service.sceneImages(1, 'p1', { text: 'x', count: 9 })).rejects.toThrow('refused');
    expect(images.generate).toHaveBeenCalledTimes(4);
  });

  it('falls back to the style background when the user has no image key', async () => {
    const images = {
      generate: jest.fn(async () => {
        throw new ServiceUnavailableException('no key');
      }),
    };
    const service = new StudioStoryboardService(buildProjects() as never, images as never);

    const result = await service.build(1, 'p1', {});

    expect(result.notice).toBe('no_image_provider');
    expect(result.scenes.every((scene) => scene.backgroundId === null)).toBe(true);
  });

  it('reports scenes the provider refused and keeps going', async () => {
    let calls = 0;
    const images = {
      generate: jest.fn(async () => {
        calls += 1;
        if (calls === 2) throw new BadGatewayException('refused');
        return { id: calls };
      }),
    };
    const service = new StudioStoryboardService(buildProjects() as never, images as never);

    const result = await service.build(1, 'p1', {});

    expect(result.notice).toBe('some_images_failed');
    expect(result.generatedCount).toBe(2);
  });

  it('skips images when asked', async () => {
    const images = { generate: jest.fn() };
    const service = new StudioStoryboardService(buildProjects() as never, images as never);

    const result = await service.build(1, 'p1', { illustrate: false });

    expect(images.generate).not.toHaveBeenCalled();
    expect(result.scenes).toHaveLength(3);
  });
});
