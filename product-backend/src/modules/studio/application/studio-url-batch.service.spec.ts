import { BadRequestException } from '@nestjs/common';
import { StudioUrlBatchService } from './studio-url-batch.service';

describe('StudioUrlBatchService', () => {
  const projects = {
    create: jest.fn(),
  };
  const agent = {
    chat: jest.fn(),
  };
  const service = new StudioUrlBatchService(
    projects as never,
    agent as never,
  );

  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('rejects fewer than two URLs', async () => {
    await expect(
      service.createAndKick({
        ownerId: 1,
        styleId: 'noticiero',
        content: 'https://only.one/test',
      }),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('creates a project and chats once per URL', async () => {
    projects.create
      .mockResolvedValueOnce({ id: 'p1' })
      .mockResolvedValueOnce({ id: 'p2' });
    agent.chat.mockResolvedValue({ toolsRun: ['research'], reply: 'ok' });

    const result = await service.createAndKick({
      ownerId: 7,
      styleId: 'noticiero',
      formatId: 'tiktok',
      content: 'https://a.test/x https://b.test/y',
    });

    expect(projects.create).toHaveBeenCalledTimes(2);
    expect(agent.chat).toHaveBeenCalledWith(7, 'p1', 'https://a.test/x');
    expect(agent.chat).toHaveBeenCalledWith(7, 'p2', 'https://b.test/y');
    expect(result.projects).toEqual([
      { projectId: 'p1', url: 'https://a.test/x', toolsRun: ['research'] },
      { projectId: 'p2', url: 'https://b.test/y', toolsRun: ['research'] },
    ]);
  });
});
