import type { PrismaService } from '../../../common/infrastructure/database/prisma.service';
import type { ScriptLinksService } from '../../scripts/application/script-links.service';
import type { StudioProjectService } from '../../studio/application/studio-project.service';
import type { VideosService } from '../../videos/application/videos.service';
import { StoryboardVideoService } from './storyboard-video.service';
import type { StoryboardsService } from './storyboards.service';

function setup(overrides: Record<string, unknown> = {}) {
  const storyboard = {
    id: 'sb1',
    title: 'Mi guion gráfico',
    scriptId: 'sc1',
    audioTrackId: 'at1',
    formatId: 'shorts',
    visualStyleId: null,
    lookId: null,
    ...overrides,
  };
  const prisma = {
    script: {
      findFirst: jest.fn().mockResolvedValue({
        id: 'sc1',
        styleId: 'reel',
        blocks: [{ id: 'b1', kind: 'body', text: 'Hola.' }],
      }),
    },
    studioProject: { update: jest.fn() },
  };
  const storyboards = {
    requireOwned: jest.fn().mockResolvedValue(storyboard),
    linkProject: jest.fn(),
  };
  const projects = { create: jest.fn().mockResolvedValue({ id: 'p1' }) };
  const scriptLinks = { linkProject: jest.fn() };
  const videos = {
    create: jest.fn().mockResolvedValue({ id: 'v1' }),
    update: jest.fn().mockResolvedValue({ id: 'v1', lookId: 'warm' }),
  };
  const service = new StoryboardVideoService(
    prisma as unknown as PrismaService,
    storyboards as unknown as StoryboardsService,
    projects as unknown as StudioProjectService,
    scriptLinks as unknown as ScriptLinksService,
    videos as unknown as VideosService,
  );
  return { prisma, storyboards, projects, scriptLinks, videos, service };
}

describe('StoryboardVideoService', () => {
  it('makes a project with the script, the track and the scenes, then its video', async () => {
    const { prisma, storyboards, projects, scriptLinks, videos, service } =
      setup();
    const video = await service.createVideo(1, 'sb1');
    expect(projects.create).toHaveBeenCalledWith(1, {
      styleId: 'reel',
      title: 'Mi guion gráfico',
      formatId: 'shorts',
    });
    expect(scriptLinks.linkProject).toHaveBeenCalledWith(1, 'sc1', 'p1');
    expect(prisma.studioProject.update).toHaveBeenCalledWith({
      where: { id: 'p1' },
      data: { audioTrackId: 'at1' },
    });
    expect(storyboards.linkProject).toHaveBeenCalledWith(1, 'sb1', 'p1');
    expect(videos.create).toHaveBeenCalledWith(1, { projectId: 'p1' });
    expect(videos.update).not.toHaveBeenCalled();
    expect(video).toEqual({ id: 'v1' });
  });

  it('works without a script and carries the look to the video', async () => {
    const { projects, scriptLinks, videos, service } = setup({
      scriptId: null,
      audioTrackId: null,
      lookId: 'warm',
    });
    await service.createVideo(1, 'sb1');
    expect(projects.create).toHaveBeenCalledWith(
      1,
      expect.objectContaining({ styleId: 'explicativo' }),
    );
    expect(scriptLinks.linkProject).not.toHaveBeenCalled();
    expect(videos.update).toHaveBeenCalledWith(1, 'v1', {
      visualStyleId: null,
      lookId: 'warm',
    });
  });
});
