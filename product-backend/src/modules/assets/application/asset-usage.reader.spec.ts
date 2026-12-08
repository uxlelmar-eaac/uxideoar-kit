import { AssetUsageReader } from './asset-usage.reader';

const prismaWith = () => ({
  studioProject: {
    findMany: jest.fn(async () => [{ id: 'p-1', title: 'Génesis', storyboardId: 'sb-1', audioTrackId: 'tr-1' }]),
  },
  storyboard: {
    findMany: jest.fn(async () => [
      {
        id: 'sb-1',
        title: 'Dios prueba a Abraham',
        scenes: [
          { backgroundId: 10, history: [9, 10] },
          { backgroundId: null, history: [] },
          'roto',
        ],
      },
    ]),
  },
  audioTrack: {
    findMany: jest.fn(async () => [
      {
        id: 'tr-1',
        title: 'Narración',
        musicAssetId: 20,
        voiceAssetId: 21,
        bedAssetId: null,
        previewAssetId: 21,
        takes: [{ assetId: 22 }],
        cues: [{ assetId: null }],
      },
    ]),
  },
  video: { findMany: jest.fn(async () => [{ id: 'v-1', title: 'Final', cover: { assetId: 10 }, projectId: 'p-1' }]) },
  brandKit: {
    findMany: jest.fn(async () => [{ id: 'b-1', name: 'Marca', logoAssetId: 30, introAssetId: null, outroAssetId: null }]),
  },
  sceneClip: { findMany: jest.fn(async () => [{ sourceAssetId: 10, clipAssetId: 40 }]) },
});

describe('AssetUsageReader', () => {
  it('finds every place that uses a file, with its project', async () => {
    const prisma = prismaWith();
    const usage = await new AssetUsageReader(prisma as never).forOwner(1);

    expect(usage.get(10)?.map((use) => use.detail)).toEqual(['Escena 1', 'Portada']);
    expect(usage.get(10)?.[0]).toMatchObject({ projectTitle: 'Génesis', kind: 'storyboard' });
    expect(usage.get(9)).toEqual([expect.objectContaining({ detail: 'Variante escena 1', variant: true, sceneNumber: 1 })]);
    expect(usage.get(21)?.map((use) => use.detail)).toEqual(['Voz', 'Mezcla']);
    expect(usage.get(22)?.[0].detail).toBe('Toma de voz');
    expect(usage.get(30)?.[0]).toMatchObject({ kind: 'brand', title: 'Marca', detail: 'Logo' });
    expect(usage.get(40)?.[0]).toMatchObject({ detail: 'Clip de escena 1', title: 'Dios prueba a Abraham' });
    for (const model of Object.values(prisma)) {
      expect(model.findMany).toHaveBeenCalledWith(expect.objectContaining({ where: expect.objectContaining({ ownerId: 1 }) }));
    }
  });

  it('links an audio track to its project through the shared script', async () => {
    const prisma = prismaWith();
    prisma.studioProject.findMany.mockResolvedValue([
      { id: 'p-2', title: 'Abraham', storyboardId: null, audioTrackId: null, scriptId: 's-1' } as never,
    ]);
    prisma.audioTrack.findMany.mockResolvedValue([
      { id: 'tr-2', title: 'Voz', scriptId: 's-1', musicAssetId: null, voiceAssetId: 50, bedAssetId: null, previewAssetId: null, takes: [], cues: [] } as never,
    ]);
    const usage = await new AssetUsageReader(prisma as never).forOwner(1);

    expect(usage.get(50)?.[0]).toMatchObject({ detail: 'Voz', projectId: 'p-2', projectTitle: 'Abraham' });
  });
});
