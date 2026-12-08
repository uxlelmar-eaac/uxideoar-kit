import { Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../../common/infrastructure/database/prisma.service';
import { filledScenes, parseStoryboardScenes } from '../domain/storyboard';
import type { StoryboardDetailView } from './storyboard.view';
import { StoryboardsService } from './storyboards.service';

export const STORYBOARD_VERSION_ORIGINS = [
  'manual',
  'illustrate',
  'sync',
  'restore',
] as const;
export type StoryboardVersionOrigin =
  (typeof STORYBOARD_VERSION_ORIGINS)[number];

const MAX_VERSIONS = 30;

export interface StoryboardVersionView {
  id: string;
  label: string;
  origin: string;
  sceneCount: number;
  illustratedCount: number;
  createdAt: string;
}

/** Saved states of a storyboard's scenes, restorable at any time. */
@Injectable()
export class StoryboardVersionsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly storyboards: StoryboardsService,
  ) {}

  async list(
    ownerId: number,
    storyboardId: string,
  ): Promise<StoryboardVersionView[]> {
    await this.storyboards.requireOwned(ownerId, storyboardId);
    const rows = await this.prisma.storyboardVersion.findMany({
      where: { storyboardId },
      orderBy: { createdAt: 'desc' },
      take: MAX_VERSIONS,
    });
    return rows.map(row => {
      const scenes = filledScenes(parseStoryboardScenes(row.scenes));
      return {
        id: row.id,
        label: row.label,
        origin: row.origin,
        sceneCount: scenes.length,
        illustratedCount: scenes.filter(scene => scene.backgroundId !== null)
          .length,
        createdAt: row.createdAt.toISOString(),
      };
    });
  }

  async save(
    ownerId: number,
    storyboardId: string,
    label?: string,
  ): Promise<StoryboardVersionView[]> {
    await this.storyboards.requireOwned(ownerId, storyboardId);
    await this.snapshot(storyboardId, {
      origin: 'manual',
      label: label?.trim() || 'Versión guardada',
    });
    return this.list(ownerId, storyboardId);
  }

  /** Keeps the current scenes; a storyboard without text has nothing worth keeping. */
  async snapshot(
    storyboardId: string,
    meta: { origin: StoryboardVersionOrigin; label: string },
  ): Promise<void> {
    const row = await this.prisma.storyboard.findUniqueOrThrow({
      where: { id: storyboardId },
    });
    const scenes = parseStoryboardScenes(row.scenes);
    if (filledScenes(scenes).length === 0) return;
    await this.prisma.storyboardVersion.create({
      data: {
        storyboardId,
        origin: meta.origin,
        label: meta.label.slice(0, 120),
        scenes: scenes as unknown as Prisma.InputJsonValue,
      },
    });
  }

  async restore(
    ownerId: number,
    storyboardId: string,
    versionId: string,
  ): Promise<StoryboardDetailView> {
    await this.storyboards.requireOwned(ownerId, storyboardId);
    const version = await this.prisma.storyboardVersion.findFirst({
      where: { id: versionId, storyboardId },
    });
    if (!version) throw new NotFoundException('Version not found.');
    await this.snapshot(storyboardId, {
      origin: 'restore',
      label: `Antes de restaurar «${version.label}»`,
    });
    await this.storyboards.saveScenes(
      ownerId,
      storyboardId,
      parseStoryboardScenes(version.scenes),
    );
    return this.storyboards.get(ownerId, storyboardId);
  }
}
