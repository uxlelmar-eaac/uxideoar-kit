import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { mkdir, rm, writeFile } from 'node:fs/promises';
import { dirname, join, normalize, sep } from 'node:path';
import * as fontkit from 'fontkit';
import { PrismaService } from '../../../common/infrastructure/database/prisma.service';
import { SUBTITLE_FONT_CATALOG } from '../../../shared/subtitle-style';
import {
  subtitleCatalogDir,
  userFontPath,
} from '../../render/infrastructure/subtitle-final-pass';
import {
  faceInfoOf,
  fontExtensionOf,
  missingGlyphs,
  SUBTITLE_FONT_MAX_BYTES,
  SubtitleFontError,
} from '../domain/subtitle-font.rules';

const CATALOG_URL = '/subtitle-fonts/catalog/';

const badRequest = (message: string) =>
  new BadRequestException({ code: 'SUBTITLE_FONT_INVALID', message });

/** Catalog and user fonts for subtitles: listing, upload with checks, files and delete. */
@Injectable()
export class SubtitleFontsService {
  constructor(private readonly prisma: PrismaService) {}

  async list(ownerId: number) {
    const user = await this.prisma.subtitleFont.findMany({
      where: { ownerId },
      orderBy: [{ family: 'asc' }, { weight: 'asc' }],
    });
    return {
      catalog: SUBTITLE_FONT_CATALOG.map(font => ({
        id: font.id,
        label: font.label,
        category: font.category,
        license: font.license,
        faces: font.faces.map(face => ({
          family: face.family,
          weight: face.weight,
          italic: face.italic,
          url: `${CATALOG_URL}${face.file}`,
        })),
      })),
      user: user.map(row => ({
        id: row.id,
        family: row.family,
        weight: row.weight,
        italic: row.italic,
        sizeBytes: row.sizeBytes,
        url: `/subtitle-fonts/${row.id}/file`,
        createdAt: row.createdAt.toISOString(),
      })),
    };
  }

  /** A catalog file by its catalog path; anything else is 404. */
  catalogFilePath(file: string): string {
    const known = SUBTITLE_FONT_CATALOG.some(font =>
      font.faces.some(face => face.file === file),
    );
    const root = subtitleCatalogDir();
    const path = normalize(join(root, file));
    if (!known || !path.startsWith(root + sep))
      throw new NotFoundException('Font not found.');
    return path;
  }

  async userFilePath(ownerId: number, id: string): Promise<string> {
    const row = await this.prisma.subtitleFont.findFirst({
      where: { id, ownerId },
    });
    if (!row) throw new NotFoundException('Font not found.');
    return userFontPath(ownerId, row.fileKey);
  }

  async upload(ownerId: number, data: Buffer, rightsAck: boolean) {
    if (!rightsAck)
      throw badRequest('Confirma que tienes derecho a usar esta fuente.');
    if (data.length === 0) throw badRequest('Sube un archivo .ttf u .otf.');
    if (data.length > SUBTITLE_FONT_MAX_BYTES)
      throw badRequest('La fuente pasa de 5 MB.');
    const extension = fontExtensionOf(data);
    if (!extension) throw badRequest('Solo se aceptan fuentes .ttf u .otf.');
    let info;
    try {
      const opened = fontkit.create(data);
      if ('fonts' in opened)
        throw new SubtitleFontError(
          'Las colecciones de fuentes (.ttc) no se aceptan.',
        );
      const missing = missingGlyphs(codePoint =>
        opened.hasGlyphForCodePoint(codePoint),
      );
      if (missing.length > 0)
        throw new SubtitleFontError(
          `A la fuente le faltan letras del español: ${missing.join(' ')}`,
        );
      info = faceInfoOf(opened);
    } catch (error) {
      throw badRequest(
        error instanceof SubtitleFontError
          ? error.message
          : 'El archivo no se pudo abrir como fuente.',
      );
    }
    const clash = await this.prisma.subtitleFont.findFirst({
      where: {
        ownerId,
        family: info.family,
        weight: info.weight,
        italic: info.italic,
      },
    });
    if (clash)
      throw new ConflictException({
        code: 'SUBTITLE_FONT_EXISTS',
        message: `Ya tienes ${info.family} ${info.weight}${info.italic ? ' itálica' : ''}.`,
      });
    const fileKey = `${randomUUID()}.${extension}`;
    const path = userFontPath(ownerId, fileKey);
    await mkdir(dirname(path), { recursive: true });
    await writeFile(path, data);
    const row = await this.prisma.subtitleFont.create({
      data: {
        ownerId,
        ...info,
        fileKey,
        sizeBytes: data.length,
        rightsAck: true,
      },
    });
    return {
      id: row.id,
      family: row.family,
      weight: row.weight,
      italic: row.italic,
      sizeBytes: row.sizeBytes,
      url: `/subtitle-fonts/${row.id}/file`,
    };
  }

  /** Styles that use it fall back to DejaVu Sans (the editor shows a notice). */
  async remove(ownerId: number, id: string): Promise<void> {
    const row = await this.prisma.subtitleFont.findFirst({
      where: { id, ownerId },
    });
    if (!row) throw new NotFoundException('Font not found.');
    await this.prisma.subtitleFont.delete({ where: { id } });
    await rm(userFontPath(ownerId, row.fileKey), { force: true });
  }
}
