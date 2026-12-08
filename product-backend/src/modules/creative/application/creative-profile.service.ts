import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../../../common/infrastructure/database/prisma.service';
import { isVerticalId, VERTICALS, type VerticalId } from '../domain/verticals';
import { findVideoTemplate, VIDEO_TEMPLATES } from '../domain/video-templates';

export interface ProjectCreativeView {
  readonly projectId: string;
  /** What the project chose; null follows the profile. */
  readonly vertical: VerticalId | null;
  /** What the script uses: the project's or else the profile's. */
  readonly effectiveVertical: VerticalId;
  readonly templateId: string | null;
  readonly presenterId: string | null;
  /** Research that holds the project's own sources. */
  readonly researchId: string | null;
}

export interface ProjectCreativeInput {
  readonly vertical?: string | null;
  readonly templateId?: string | null;
  readonly presenterId?: string | null;
}

const TITLE_MAX = 120;

/** Niche of the user and of each project, the project template and presenter, and its own sources. */
@Injectable()
export class CreativeProfileService {
  constructor(private readonly prisma: PrismaService) {}

  catalog() {
    return { verticals: VERTICALS, templates: VIDEO_TEMPLATES };
  }

  async profile(userId: number): Promise<{ vertical: VerticalId }> {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { vertical: true },
    });
    return {
      vertical: isVerticalId(user?.vertical) ? user.vertical : 'general',
    };
  }

  async setProfile(
    userId: number,
    vertical: string,
  ): Promise<{ vertical: VerticalId }> {
    if (!isVerticalId(vertical))
      throw new BadRequestException('Nicho desconocido.');
    await this.prisma.user.update({
      where: { id: userId },
      data: { vertical },
    });
    return { vertical };
  }

  async project(
    userId: number,
    projectId: string,
  ): Promise<ProjectCreativeView> {
    const project = await this.requireProject(userId, projectId);
    const profile = await this.profile(userId);
    const vertical = isVerticalId(project.vertical) ? project.vertical : null;
    return {
      projectId: project.id,
      vertical,
      effectiveVertical: vertical ?? profile.vertical,
      templateId: project.templateId,
      presenterId: project.presenterId,
      researchId: project.researchId,
    };
  }

  async setProject(
    userId: number,
    projectId: string,
    input: ProjectCreativeInput,
  ): Promise<ProjectCreativeView> {
    await this.requireProject(userId, projectId);
    const data: {
      vertical?: string | null;
      templateId?: string | null;
      presenterId?: string | null;
    } = {};
    if (input.vertical !== undefined) {
      if (input.vertical !== null && !isVerticalId(input.vertical))
        throw new BadRequestException('Nicho desconocido.');
      data.vertical = input.vertical;
    }
    if (input.templateId !== undefined) {
      if (input.templateId !== null && !findVideoTemplate(input.templateId)) {
        throw new BadRequestException('Plantilla desconocida.');
      }
      data.templateId = input.templateId;
    }
    if (input.presenterId !== undefined) {
      if (input.presenterId !== null) {
        const presenter = await this.prisma.presenter.findFirst({
          where: { id: input.presenterId, ownerId: userId },
        });
        if (!presenter)
          throw new NotFoundException('Presentador no encontrado.');
      }
      data.presenterId = input.presenterId;
    }
    await this.prisma.studioProject.update({ where: { id: projectId }, data });
    return this.project(userId, projectId);
  }

  /** The research that keeps the project's own sources; created and linked on first use. */
  async sourcesResearch(
    userId: number,
    projectId: string,
  ): Promise<{ researchId: string }> {
    const project = await this.requireProject(userId, projectId);
    if (project.researchId) return { researchId: project.researchId };
    const research = await this.prisma.research.create({
      data: {
        ownerId: userId,
        title: `Fuentes: ${project.title}`.slice(0, TITLE_MAX),
        question: project.brief?.trim() || project.title,
      },
    });
    await this.prisma.studioProject.update({
      where: { id: project.id },
      data: { researchId: research.id },
    });
    return { researchId: research.id };
  }

  private async requireProject(userId: number, projectId: string) {
    const project = await this.prisma.studioProject.findFirst({
      where: { id: projectId, ownerId: userId },
    });
    if (!project) throw new NotFoundException('Proyecto no encontrado.');
    return project;
  }
}
