import { NotFoundException } from '@nestjs/common';
import type { StudioProjectService } from '../application/studio-project.service';
import { StudioController } from './studio.controller';

const controllerWith = (text: string | null) => {
  const projects = {
    getArtifactText: jest.fn().mockResolvedValue(text),
  } as unknown as StudioProjectService;
  const none = {} as never;
  return new StudioController(projects, none, none, none, none, none);
};

describe('StudioController artifacts', () => {
  it('answers an optional probe for a missing artifact with null', async () => {
    await expect(
      controllerWith(null).getArtifact('p', 'research.md', 1, '1'),
    ).resolves.toEqual({ readyKey: 'research.md', textContent: null });
  });

  it('keeps the 404 for a plain read of a missing artifact', async () => {
    await expect(
      controllerWith(null).getArtifact('p', 'research.md', 1),
    ).rejects.toBeInstanceOf(NotFoundException);
  });

  it('returns the text when the artifact exists', async () => {
    await expect(
      controllerWith('# Fuentes').getArtifact('p', 'research.md', 1, '1'),
    ).resolves.toEqual({ readyKey: 'research.md', textContent: '# Fuentes' });
  });
});
