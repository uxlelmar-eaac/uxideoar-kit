import { ForbiddenException, NotFoundException } from '@nestjs/common';
import { StudioProjectManagementService } from './studio-project-management.service';

const makeService = (owner: number | null) => {
  const studioProject = {
    findUnique: jest.fn().mockResolvedValue(owner === null ? null : { ownerId: owner }),
    update: jest.fn().mockResolvedValue({ id: 'p1' }),
    delete: jest.fn().mockResolvedValue({ id: 'p1' }),
  };
  const service = new StudioProjectManagementService({ studioProject } as never);
  return { service, studioProject };
};

describe('StudioProjectManagementService', () => {
  it('renames with a trimmed title and archives', async () => {
    const { service, studioProject } = makeService(7);
    await service.update(7, 'p1', { title: '  Nuevo  ' });
    expect(studioProject.update).toHaveBeenLastCalledWith({ where: { id: 'p1' }, data: { title: 'Nuevo' } });
    await service.update(7, 'p1', { status: 'ARCHIVED' });
    expect(studioProject.update).toHaveBeenLastCalledWith({ where: { id: 'p1' }, data: { status: 'ARCHIVED' } });
  });

  it('deletes only the owner\'s project', async () => {
    const { service, studioProject } = makeService(7);
    await expect(service.remove(7, 'p1')).resolves.toEqual({ id: 'p1' });
    expect(studioProject.delete).toHaveBeenCalledWith({ where: { id: 'p1' } });
    await expect(makeService(8).service.remove(7, 'p1')).rejects.toBeInstanceOf(ForbiddenException);
    await expect(makeService(null).service.update(7, 'p1', {})).rejects.toBeInstanceOf(NotFoundException);
  });
});
