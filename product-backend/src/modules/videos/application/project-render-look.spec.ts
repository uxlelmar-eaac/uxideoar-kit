import { projectRenderLook } from './project-render-look';

const prismaWith = (job: object | null) => {
  const findFirst = jest.fn().mockResolvedValue(job);
  return { prisma: { renderJob: { findFirst } } as never, findFirst };
};

describe('projectRenderLook', () => {
  it('takes the voice and look of the last finished quick render', async () => {
    const { prisma, findFirst } = prismaWith({
      voiceId: 'es-MX-JorgeNeural',
      lookId: 'calido',
      visualStyleId: null,
    });
    await expect(projectRenderLook(prisma, 15, 'p1')).resolves.toEqual({
      voiceId: 'es-MX-JorgeNeural',
      lookId: 'calido',
      visualStyleId: null,
    });
    const [query] = findFirst.mock.calls[0] as [{ where: object }];
    expect(query.where).toEqual({
      ownerId: 15,
      studioProjectId: 'p1',
      status: 'SUCCEEDED',
      videoId: null,
    });
  });

  it('leaves the defaults when the project never rendered', async () => {
    await expect(
      projectRenderLook(prismaWith(null).prisma, 15, 'p1'),
    ).resolves.toEqual({});
  });
});
