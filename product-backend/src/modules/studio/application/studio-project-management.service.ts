import { ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../../common/infrastructure/database/prisma.service';

/** What the owner can change on a project from Inicio. Restoring sets it back to in progress. */
export interface StudioProjectChanges {
  title?: string;
  status?: 'ACTIVE' | 'ARCHIVED';
}

/** Rename, archive, restore and delete studio projects from the owner's project list. */
@Injectable()
export class StudioProjectManagementService {
  constructor(private readonly prisma: PrismaService) {}

  async update(ownerId: number, projectId: string, changes: StudioProjectChanges) {
    await this.requireOwned(ownerId, projectId);
    const title = changes.title?.trim();
    return this.prisma.studioProject.update({
      where: { id: projectId },
      data: { ...(title ? { title } : {}), ...(changes.status ? { status: changes.status } : {}) },
    });
  }

  /**
   * Deletes the project with its artifacts and agent thread (cascade). Workshop items it
   * used (research, script, track, storyboard, videos) stay in their libraries. The
   * workspace folder on disk is kept, since renders may still point into it.
   */
  async remove(ownerId: number, projectId: string): Promise<{ id: string }> {
    await this.requireOwned(ownerId, projectId);
    await this.prisma.studioProject.delete({ where: { id: projectId } });
    return { id: projectId };
  }

  private async requireOwned(ownerId: number, projectId: string): Promise<void> {
    const project = await this.prisma.studioProject.findUnique({
      where: { id: projectId },
      select: { ownerId: true },
    });
    if (!project) throw new NotFoundException('Project not found.');
    if (project.ownerId !== ownerId) throw new ForbiddenException('Not your project.');
  }
}
