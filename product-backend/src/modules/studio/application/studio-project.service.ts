import {
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { StudioProject } from '@prisma/client';
import { join } from 'node:path';
import { mkdirSync } from 'node:fs';
import { PrismaService } from '../../../common/infrastructure/database/prisma.service';
import { studioDir } from '../../../common/infrastructure/object-storage/storage-paths';
import { StyleCatalogService } from '../../styles/application/style-catalog.service';
import {
  buildStagesProgress,
  toStagesProgressDto,
  type StagesProgressDto,
} from '../../styles/domain/stages';
import type { StyleCard } from '../../styles/domain/style-card';
import { slugifyProjectTitle } from '../domain/project-slug';

export interface StudioProjectDto {
  id: string;
  styleId: string;
  title: string;
  slug: string;
  formatId: string;
  status: string;
  brief: string | null;
  /** Workshop research feeding this project's script, if one was linked. */
  researchId: string | null;
  /** Workshop script narrating this project, if one was linked. */
  scriptId: string | null;
  /** Workshop audio track giving this project its voice and background, if one was linked. */
  audioTrackId: string | null;
  /** Workshop storyboard writing this project's scenes, if one was linked. */
  storyboardId: string | null;
  workspacePath: string;
  createdAt: string;
  updatedAt: string;
}

@Injectable()
export class StudioProjectService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly styles: StyleCatalogService,
  ) {}

  async create(
    ownerId: number,
    input: {
      styleId: string;
      title: string;
      formatId?: string;
      brief?: string;
    },
  ): Promise<StudioProjectDto> {
    const card = await this.styles.getCard(input.styleId, ownerId);
    const prefix = card.batch?.prefix ?? '';
    let slug = slugifyProjectTitle(input.title, prefix);
    slug = await this.ensureUniqueSlug(ownerId, slug);

    const workspacePath = join(studioDir(), String(ownerId), slug);
    mkdirSync(workspacePath, { recursive: true });

    const project = await this.prisma.studioProject.create({
      data: {
        ownerId,
        styleId: card.id,
        title: input.title.trim() || card.title,
        slug,
        formatId: input.formatId ?? card.defaults.preferredFormatId,
        brief: input.brief?.trim() || null,
        workspacePath,
      },
    });

    await this.prisma.studioSession.create({
      data: { projectId: project.id },
    });

    return this.toDto(project);
  }

  /** Owner's projects: the working ones by default, or only the archived ones. */
  async list(ownerId: number, options: { archived?: boolean } = {}): Promise<StudioProjectDto[]> {
    const rows = await this.prisma.studioProject.findMany({
      where: { ownerId, status: options.archived ? 'ARCHIVED' : { not: 'ARCHIVED' } },
      orderBy: { updatedAt: 'desc' },
      take: 50,
    });
    return rows.map((row) => this.toDto(row));
  }

  async get(ownerId: number, projectId: string) {
    const project = await this.requireOwned(ownerId, projectId);
    const card = await this.styles.getCard(project.styleId, ownerId);
    const progress = await this.progressFor(project.id, card);
    const session = await this.prisma.studioSession.findFirst({
      where: { projectId: project.id },
      orderBy: { createdAt: 'desc' },
    });
    return {
      project: this.toDto(project),
      card,
      progress,
      sessionId: session?.id ?? null,
    };
  }

  async stages(ownerId: number, projectId: string): Promise<StagesProgressDto> {
    const project = await this.requireOwned(ownerId, projectId);
    const card = await this.styles.getCard(project.styleId, ownerId);
    return this.progressFor(project.id, card);
  }

  async upsertArtifact(
    ownerId: number,
    projectId: string,
    input: {
      readyKey: string;
      kind: string;
      textContent?: string;
      storedPath?: string;
      assetId?: number;
      renderJobId?: string;
      byteSize?: number;
    },
  ) {
    await this.requireOwned(ownerId, projectId);
    const row = await this.prisma.projectArtifact.upsert({
      where: {
        projectId_readyKey: {
          projectId,
          readyKey: input.readyKey,
        },
      },
      create: {
        projectId,
        readyKey: input.readyKey,
        kind: input.kind,
        textContent: input.textContent,
        storedPath: input.storedPath,
        assetId: input.assetId,
        renderJobId: input.renderJobId,
        byteSize: input.byteSize ?? input.textContent?.length ?? 0,
      },
      update: {
        kind: input.kind,
        textContent: input.textContent,
        storedPath: input.storedPath,
        assetId: input.assetId,
        renderJobId: input.renderJobId,
        byteSize: input.byteSize ?? input.textContent?.length ?? 0,
      },
    });
    await this.prisma.studioProject.update({
      where: { id: projectId },
      data: { updatedAt: new Date() },
    });
    return row;
  }

  async getArtifactText(
    ownerId: number,
    projectId: string,
    readyKey: string,
  ): Promise<string | null> {
    await this.requireOwned(ownerId, projectId);
    const row = await this.prisma.projectArtifact.findUnique({
      where: { projectId_readyKey: { projectId, readyKey } },
    });
    return row?.textContent ?? null;
  }

  /** Linked library asset for a readyKey (e.g. user narration.wav). */
  async getArtifactAssetId(
    ownerId: number,
    projectId: string,
    readyKey: string,
  ): Promise<number | null> {
    await this.requireOwned(ownerId, projectId);
    const row = await this.prisma.projectArtifact.findUnique({
      where: { projectId_readyKey: { projectId, readyKey } },
      select: { assetId: true },
    });
    return row?.assetId ?? null;
  }

  /** Deletes stage markers so the agent can reconfigure and re-enqueue. */
  async invalidateArtifacts(
    ownerId: number,
    projectId: string,
    readyKeys: readonly string[],
  ): Promise<number> {
    await this.requireOwned(ownerId, projectId);
    if (readyKeys.length === 0) return 0;
    const result = await this.prisma.projectArtifact.deleteMany({
      where: { projectId, readyKey: { in: [...readyKeys] } },
    });
    await this.touchProject(projectId, { status: 'ACTIVE' });
    return result.count;
  }

  async appendBriefNote(
    ownerId: number,
    projectId: string,
    note: string,
  ): Promise<void> {
    const project = await this.requireOwned(ownerId, projectId);
    const trimmed = note.trim();
    if (!trimmed) return;
    const next = project.brief
      ? `${project.brief.trim()}\n${trimmed}`
      : trimmed;
    await this.touchProject(projectId, {
      brief: next.slice(0, 8000),
      status: 'ACTIVE',
    });
  }

  /** Promote delivery placeholders after a linked render succeeds. */
  async promoteRenderSuccess(projectId: string, jobId: string): Promise<void> {
    const video = await this.prisma.projectArtifact.findFirst({
      where: { projectId, readyKey: 'out/final.mp4', renderJobId: jobId },
    });
    if (video) {
      await this.prisma.projectArtifact.update({
        where: { id: video.id },
        data: { kind: 'video' },
      });
    }
    const cover = await this.prisma.projectArtifact.findFirst({
      where: { projectId, readyKey: 'cover.png' },
    });
    if (cover && (cover.kind === 'cover_pending' || cover.renderJobId === jobId)) {
      await this.prisma.projectArtifact.update({
        where: { id: cover.id },
        data: { kind: 'image', renderJobId: jobId, textContent: jobId },
      });
    }
    const narration = await this.prisma.projectArtifact.findFirst({
      where: { projectId, readyKey: 'narration.wav', kind: 'voice_pending' },
    });
    if (narration) {
      await this.prisma.projectArtifact.update({
        where: { id: narration.id },
        data: { kind: 'voice' },
      });
    }
    await this.touchProject(projectId, { status: 'COMPLETED' });
  }

  private async progressFor(
    projectId: string,
    card: StyleCard,
  ): Promise<StagesProgressDto> {
    const artifacts = await this.prisma.projectArtifact.findMany({
      where: { projectId },
      select: { readyKey: true, kind: true, renderJobId: true },
    });
    const artifactMap = new Map(
      artifacts.map((row) => [row.readyKey, row]),
    );
    const jobIds = [
      ...new Set(
        artifacts
          .map((row) => row.renderJobId)
          .filter((id): id is string => !!id),
      ),
    ];
    const jobRows =
      jobIds.length === 0
        ? []
        : await this.prisma.renderJob.findMany({
            where: { id: { in: jobIds } },
            select: { id: true, status: true, progress: true, stage: true },
          });
    const jobs = new Map(jobRows.map((row) => [row.id, row]));
    const session = await this.prisma.studioSession.findFirst({
      where: { projectId },
      orderBy: { createdAt: 'desc' },
      select: { status: true },
    });
    return toStagesProgressDto(
      buildStagesProgress(card.stages ?? [], artifactMap, jobs, {
        sessionRunning: session?.status === 'RUNNING',
      }),
    );
  }

  private async requireOwned(ownerId: number, projectId: string) {
    const project = await this.prisma.studioProject.findUnique({
      where: { id: projectId },
    });
    if (!project) throw new NotFoundException('Project not found.');
    if (project.ownerId !== ownerId) {
      throw new ForbiddenException('Not your project.');
    }
    return project;
  }

  private async touchProject(
    projectId: string,
    data: { status?: 'ACTIVE' | 'COMPLETED'; brief?: string },
  ): Promise<void> {
    await this.prisma.studioProject.update({
      where: { id: projectId },
      data: { ...data, updatedAt: new Date() },
    });
  }

  private async ensureUniqueSlug(ownerId: number, slug: string): Promise<string> {
    let candidate = slug;
    let n = 2;
    while (
      await this.prisma.studioProject.findUnique({
        where: { ownerId_slug: { ownerId, slug: candidate } },
      })
    ) {
      candidate = `${slug}-${n}`;
      n += 1;
    }
    return candidate;
  }

  private toDto(row: StudioProject): StudioProjectDto {
    return {
      id: row.id,
      styleId: row.styleId,
      title: row.title,
      slug: row.slug,
      formatId: row.formatId,
      status: row.status,
      brief: row.brief,
      researchId: row.researchId,
      scriptId: row.scriptId,
      audioTrackId: row.audioTrackId,
      storyboardId: row.storyboardId,
      workspacePath: row.workspacePath,
      createdAt: row.createdAt.toISOString(),
      updatedAt: row.updatedAt.toISOString(),
    };
  }
}
