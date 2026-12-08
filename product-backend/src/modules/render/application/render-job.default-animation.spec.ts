import { RenderJobRepository } from '../infrastructure/render-job.repository';
import { RenderJobService, type RenderActor } from './render-job.service';

const owner: RenderActor = { id: 7, role: 'CLIENT' };

const command = {
  organizationId: null,
  templateId: 'explainer-horizontal',
  scriptText: 'A script.',
  voiceEnabled: false,
};

const buildService = (providers: string[] | null) => {
  const repository = {
    create: jest.fn(async (created: unknown) => created),
    countOpen: jest.fn(async () => 0),
  } as unknown as RenderJobRepository;
  const videos = providers === null ? null : { providers: jest.fn(async () => providers) };
  const registry = { abort: jest.fn(), begin: jest.fn(), end: jest.fn() };
  return { service: new RenderJobService(repository, registry as never, null, videos as never), videos };
};

describe('RenderJobService default animation', () => {
  it('animates with AI when the owner has a video provider connected', async () => {
    const { service, videos } = buildService(['grok']);
    const job = await service.create(command, owner);
    expect(job.source.animation).toEqual({ mode: 'ai', providerId: null, intensity: 'media' });
    expect(videos!.providers).toHaveBeenCalledWith(7);
  });

  it('moves locally without a video provider', async () => {
    expect((await buildService([]).service.create(command, owner)).source.animation?.mode).toBe('local');
    expect((await buildService(null).service.create(command, owner)).source.animation?.mode).toBe('local');
  });

  it('keeps the animation the video chose', async () => {
    const { service, videos } = buildService(['grok']);
    const job = await service.create(
      { ...command, finish: { animation: { mode: 'none', providerId: null, intensity: 'suave' } } },
      owner,
    );
    expect(job.source.animation).toEqual({ mode: 'none', providerId: null, intensity: 'suave' });
    expect(videos!.providers).not.toHaveBeenCalled();
  });
});
