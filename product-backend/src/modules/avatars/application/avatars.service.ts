import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { Avatar, Prisma } from '@prisma/client';
import { randomUUID } from 'node:crypto';
import { PrismaService } from '../../../common/infrastructure/database/prisma.service';
import { parseSetTemplate } from '../domain/avatar-shot-catalog';
import {
  AvatarRuleViolationError,
  duplicateAvatarName,
  normalizeAvatarDescription,
  normalizeAvatarName,
  parseAvatarFraming,
  parseAvatarKind,
  parseStylePreset,
} from '../domain/avatar.rules';
import {
  copyAvatarDir,
  removeAvatarDir,
  resolveAvatarFile,
} from '../infrastructure/avatar-storage';
import { avatarView, type AvatarView } from './avatar.view';

export interface AvatarInput {
  readonly name?: string;
  readonly kind?: string;
  readonly framing?: string;
  readonly description?: string;
  readonly stylePreset?: string | null;
  readonly styleFromBrand?: boolean;
  readonly projectId?: string | null;
  readonly anchorSlot?: string;
  readonly templateId?: string;
  readonly archived?: boolean;
  readonly folderId?: string | null;
}

/** Turns a domain rule into a 400 with its code. */
export const asBadRequest = <T>(run: () => T): T => {
  try {
    return run();
  } catch (error) {
    if (error instanceof AvatarRuleViolationError) {
      throw new BadRequestException({
        code: error.code,
        message: error.message,
      });
    }
    throw error;
  }
};

const ANCHOR_SLOTS = new Set([
  'frontal',
  'three_quarter_left',
  'three_quarter_right',
  'smile',
]);

/** Gallery management: list, create, edit, archive, duplicate and delete (AV-0.4, AV-2.2). */
@Injectable()
export class AvatarsService {
  constructor(private readonly prisma: PrismaService) {}

  async list(userId: number, archived = false): Promise<AvatarView[]> {
    const rows = await this.prisma.avatar.findMany({
      where: { ownerId: userId, archivedAt: archived ? { not: null } : null },
      orderBy: { updatedAt: 'desc' },
      include: { shots: true },
    });
    return rows.map(row => avatarView(row, row.shots, true));
  }

  async get(userId: number, id: string): Promise<AvatarView> {
    const avatar = await this.require(userId, id);
    const shots = await this.prisma.avatarShot.findMany({
      where: { avatarId: id },
      orderBy: { createdAt: 'asc' },
    });
    return avatarView(avatar, shots, true);
  }

  async create(userId: number, input: AvatarInput): Promise<AvatarView> {
    const data = asBadRequest(() => ({
      name: normalizeAvatarName(input.name),
      kind: parseAvatarKind(input.kind ?? 'illustrated'),
      framing: parseAvatarFraming(input.framing ?? 'bust'),
      description: normalizeAvatarDescription(input.description),
      stylePreset: parseStylePreset(input.stylePreset),
    }));
    const projectId = await this.ownProject(userId, input.projectId ?? null);
    const row = await this.prisma.avatar.create({
      data: {
        ...data,
        ownerId: userId,
        styleFromBrand: input.styleFromBrand === true,
        projectId,
        anchorSlot: this.anchorSlot(input.anchorSlot),
        templateId: parseSetTemplate(input.templateId),
        folderId: await this.ownFolder(userId, input.folderId ?? null),
      },
    });
    return avatarView(row, [], true);
  }

  async update(
    userId: number,
    id: string,
    input: AvatarInput,
  ): Promise<AvatarView> {
    await this.require(userId, id);
    const data: Prisma.AvatarUncheckedUpdateInput = asBadRequest(() => ({
      ...(input.name !== undefined
        ? { name: normalizeAvatarName(input.name) }
        : {}),
      ...(input.kind !== undefined
        ? { kind: parseAvatarKind(input.kind) }
        : {}),
      ...(input.framing !== undefined
        ? { framing: parseAvatarFraming(input.framing) }
        : {}),
      ...(input.description !== undefined
        ? { description: normalizeAvatarDescription(input.description) }
        : {}),
      ...(input.stylePreset !== undefined
        ? { stylePreset: parseStylePreset(input.stylePreset) }
        : {}),
    }));
    if (input.styleFromBrand !== undefined)
      data.styleFromBrand = input.styleFromBrand === true;
    if (input.anchorSlot !== undefined)
      data.anchorSlot = this.anchorSlot(input.anchorSlot);
    if (input.templateId !== undefined)
      data.templateId = parseSetTemplate(input.templateId);
    if (input.projectId !== undefined)
      data.projectId = await this.ownProject(userId, input.projectId);
    if (input.folderId !== undefined)
      data.folderId = await this.ownFolder(userId, input.folderId);
    if (input.archived !== undefined)
      data.archivedAt = input.archived ? new Date() : null;
    await this.prisma.avatar.update({ where: { id }, data });
    return this.get(userId, id);
  }

  /** Copies the avatar, its shots and its folder on disk; the copy is never archived. */
  async duplicate(userId: number, id: string): Promise<AvatarView> {
    const source = await this.require(userId, id);
    const shots = await this.prisma.avatarShot.findMany({
      where: { avatarId: id },
    });
    const copyId = randomUUID();
    const shotIds = new Map(shots.map(shot => [shot.id, randomUUID()]));
    await copyAvatarDir(id, copyId);
    await this.prisma.$transaction([
      this.prisma.avatar.create({
        data: {
          ...this.copyFields(source),
          id: copyId,
          name: duplicateAvatarName(source.name),
          anchorShotId: source.anchorShotId
            ? (shotIds.get(source.anchorShotId) ?? null)
            : null,
        },
      }),
      this.prisma.avatarShot.createMany({
        data: shots.map(
          ({
            id: shotId,
            avatarId: _avatarId,
            createdAt: _c,
            updatedAt: _u,
            validation,
            costUsd: _costUsd,
            ...shot
          }) => ({
            ...shot,
            id: shotIds.get(shotId) ?? randomUUID(),
            avatarId: copyId,
            // The copy spent nothing: costs stay with the original.
            costUsd: null,
            validation: validation ?? undefined,
            status:
              shot.status === 'generating' || shot.status === 'queued'
                ? 'failed'
                : shot.status,
          }),
        ),
      }),
    ]);
    return this.get(userId, copyId);
  }

  async remove(userId: number, id: string): Promise<void> {
    await this.require(userId, id);
    await this.prisma.avatar.delete({ where: { id } });
    await removeAvatarDir(id);
  }

  /** Absolute path of one shot image, after checking the avatar is the user's. */
  async shotImagePath(
    userId: number,
    avatarId: string,
    shotId: string,
  ): Promise<string> {
    await this.require(userId, avatarId);
    const shot = await this.prisma.avatarShot.findFirst({
      where: { id: shotId, avatarId },
    });
    if (!shot?.path)
      throw new NotFoundException('La toma aún no tiene imagen.');
    return resolveAvatarFile(avatarId, shot.path);
  }

  async require(userId: number, id: string): Promise<Avatar> {
    const row = await this.prisma.avatar.findFirst({
      where: { id, ownerId: userId },
    });
    if (!row) throw new NotFoundException('Avatar no encontrado.');
    return row;
  }

  private copyFields(source: Avatar): Prisma.AvatarUncheckedCreateInput {
    const {
      id: _id,
      createdAt: _c,
      updatedAt: _u,
      archivedAt: _a,
      sourcePaths,
      ...rest
    } = source;
    return {
      ...rest,
      sourcePaths: sourcePaths ?? [],
      status: source.status === 'generating' ? 'draft' : source.status,
    };
  }

  private anchorSlot(raw: unknown): string {
    return typeof raw === 'string' && ANCHOR_SLOTS.has(raw) ? raw : 'frontal';
  }

  private async ownProject(
    userId: number,
    projectId: string | null,
  ): Promise<string | null> {
    if (!projectId) return null;
    const project = await this.prisma.studioProject.findFirst({
      where: { id: projectId, ownerId: userId },
    });
    if (!project) throw new BadRequestException('Ese proyecto no es tuyo.');
    return project.id;
  }

  private async ownFolder(
    userId: number,
    folderId: string | null,
  ): Promise<string | null> {
    if (!folderId) return null;
    const folder = await this.prisma.libraryFolder.findFirst({
      where: { id: folderId, ownerId: userId, section: 'AVATAR' },
    });
    if (!folder) throw new BadRequestException('Carpeta desconocida.');
    return folder.id;
  }
}
