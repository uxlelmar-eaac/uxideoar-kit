import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { Prisma, SubtitleStyle as SubtitleStyleRow } from '@prisma/client';
import { PrismaService } from '../../../common/infrastructure/database/prisma.service';
import {
  assertSubtitleStyle,
  defaultSubtitleStyle,
  SubtitleStyleError,
  type SubtitleStyle,
} from '../../../shared/subtitle-style';
import {
  SUBTITLE_STYLE_NAME_MAX,
  styleOfRow,
  toStyleView,
  type SubtitleStyleView,
} from '../domain/subtitle-style.view';
import { SubtitleLinkRepository } from '../infrastructure/subtitle-link.repository';

export interface SubtitleStyleInput {
  readonly name?: string;
  readonly style?: Record<string, unknown>;
  readonly archived?: boolean;
}

const json = (style: SubtitleStyle) =>
  style as unknown as Prisma.InputJsonValue;

const validStyle = (raw: unknown): SubtitleStyle => {
  try {
    return assertSubtitleStyle(raw);
  } catch (error) {
    if (error instanceof SubtitleStyleError)
      throw new BadRequestException({
        code: 'SUBTITLE_STYLE_INVALID',
        message: error.message,
      });
    throw error;
  }
};

const cleanName = (name: string | undefined, fallback: string): string =>
  (name?.trim() || fallback).slice(0, SUBTITLE_STYLE_NAME_MAX);

/**
 * The style gallery (PLAN-SUBTITULOS phase 4): system styles everyone sees,
 * and the user's own. Editing a system style makes a personal copy that
 * replaces it in the gallery and can be reset back to the original.
 */
@Injectable()
export class SubtitleStylesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly links: SubtitleLinkRepository,
  ) {}

  async list(ownerId: number, archived = false): Promise<SubtitleStyleView[]> {
    const rows = await this.prisma.subtitleStyle.findMany({
      where: { OR: [{ ownerId }, { ownerId: null, systemKey: { not: null } }] },
      orderBy: [{ updatedAt: 'desc' }],
    });
    const copied = new Set(
      rows
        .filter(row => row.ownerId === ownerId && row.baseSystemKey)
        .map(row => row.baseSystemKey),
    );
    const usage = await this.links.usageCounts(ownerId);
    return rows
      .filter(row => !(row.systemKey && copied.has(row.systemKey)))
      .filter(row => (row.archivedAt !== null) === archived)
      .sort(
        (a, b) =>
          Number(Boolean(b.systemKey)) - Number(Boolean(a.systemKey)) ||
          b.updatedAt.getTime() - a.updatedAt.getTime(),
      )
      .map(row => toStyleView(row, usage.get(row.id) ?? 0));
  }

  /** A style the user may use: a system style or one of theirs. */
  async requireVisible(ownerId: number, id: string): Promise<SubtitleStyleRow> {
    const row = await this.prisma.subtitleStyle.findUnique({ where: { id } });
    if (!row || (row.ownerId !== null && row.ownerId !== ownerId))
      throw new NotFoundException('Subtitle style not found.');
    return row;
  }

  private async requireOwn(
    ownerId: number,
    id: string,
  ): Promise<SubtitleStyleRow> {
    const row = await this.requireVisible(ownerId, id);
    if (row.ownerId !== ownerId)
      throw new ForbiddenException({
        code: 'SUBTITLE_STYLE_SYSTEM',
        message: 'Los estilos del sistema no se pueden borrar.',
      });
    return row;
  }

  async get(ownerId: number, id: string): Promise<SubtitleStyleView> {
    const row = await this.requireVisible(ownerId, id);
    const usage = await this.links.usageCounts(ownerId);
    return toStyleView(row, usage.get(row.id) ?? 0);
  }

  async create(
    ownerId: number,
    input: SubtitleStyleInput,
  ): Promise<SubtitleStyleView> {
    const style = input.style
      ? validStyle(input.style)
      : defaultSubtitleStyle();
    const row = await this.prisma.subtitleStyle.create({
      data: {
        ownerId,
        name: cleanName(input.name, 'Estilo nuevo'),
        style: json(style),
      },
    });
    return toStyleView(row);
  }

  async update(
    ownerId: number,
    id: string,
    input: SubtitleStyleInput,
  ): Promise<SubtitleStyleView> {
    const row = await this.requireVisible(ownerId, id);
    const style = input.style ? validStyle(input.style) : undefined;
    const archivedAt =
      input.archived === undefined
        ? undefined
        : input.archived
          ? new Date()
          : null;
    if (row.systemKey) {
      const copy = await this.prisma.subtitleStyle.upsert({
        where: {
          ownerId_baseSystemKey: { ownerId, baseSystemKey: row.systemKey },
        },
        create: {
          ownerId,
          baseSystemKey: row.systemKey,
          name: cleanName(input.name, row.name),
          style: json(style ?? styleOfRow(row)),
          ...(archivedAt !== undefined ? { archivedAt } : {}),
        },
        update: {
          ...(input.name ? { name: cleanName(input.name, row.name) } : {}),
          ...(style ? { style: json(style) } : {}),
          ...(archivedAt !== undefined ? { archivedAt } : {}),
        },
      });
      await this.links.relink(ownerId, row.id, copy.id);
      return this.get(ownerId, copy.id);
    }
    if (row.ownerId !== ownerId)
      throw new NotFoundException('Subtitle style not found.');
    await this.prisma.subtitleStyle.update({
      where: { id },
      data: {
        ...(input.name ? { name: cleanName(input.name, row.name) } : {}),
        ...(style ? { style: json(style) } : {}),
        ...(archivedAt !== undefined ? { archivedAt } : {}),
      },
    });
    return this.get(ownerId, id);
  }

  /** Drops the personal copy of a system style; its videos go back to the original. */
  async reset(ownerId: number, id: string): Promise<SubtitleStyleView> {
    const row = await this.requireOwn(ownerId, id);
    const system = row.baseSystemKey
      ? await this.prisma.subtitleStyle.findUnique({
          where: { systemKey: row.baseSystemKey },
        })
      : null;
    if (!system)
      throw new BadRequestException({
        code: 'SUBTITLE_STYLE_NOT_A_COPY',
        message: 'Este estilo no viene de un estilo del sistema.',
      });
    await this.links.relink(ownerId, row.id, system.id);
    await this.prisma.subtitleStyle.delete({ where: { id: row.id } });
    return this.get(ownerId, system.id);
  }

  async duplicate(ownerId: number, id: string): Promise<SubtitleStyleView> {
    const row = await this.requireVisible(ownerId, id);
    const copy = await this.prisma.subtitleStyle.create({
      data: {
        ownerId,
        name: cleanName(`${row.name} (copia)`, row.name),
        style: json(styleOfRow(row)),
      },
    });
    return toStyleView(copy);
  }

  /** Deletes one of the user's styles; its videos fall back to the kit style or Clásico. */
  async remove(ownerId: number, id: string): Promise<void> {
    await this.requireOwn(ownerId, id);
    await this.prisma.subtitleStyle.delete({ where: { id } });
  }

  /** Default style of a brand kit («Estilo de subtítulos» in the kit). */
  async setKitStyle(
    ownerId: number,
    kitId: string,
    styleId: string | null,
  ): Promise<{ kitId: string; styleId: string | null }> {
    const kit = await this.prisma.brandKit.findFirst({
      where: { id: kitId, ownerId },
      select: { id: true },
    });
    if (!kit) throw new NotFoundException('Brand kit not found.');
    if (styleId) await this.requireVisible(ownerId, styleId);
    await this.links.setKitStyle(kitId, styleId);
    return { kitId, styleId };
  }

  async kitStyle(
    ownerId: number,
    kitId: string,
  ): Promise<{ kitId: string; styleId: string | null }> {
    const kit = await this.prisma.brandKit.findFirst({
      where: { id: kitId, ownerId },
      select: { id: true },
    });
    if (!kit) throw new NotFoundException('Brand kit not found.');
    return { kitId, styleId: await this.links.kitStyleId(kitId) };
  }
}
