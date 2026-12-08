import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import { PrismaService } from '../../../common/infrastructure/database/prisma.service';
import {
  CAPTION_FONTS,
  LOGO_POSITIONS,
} from '../../render/domain/render-finish';
import { isOwnVoiceRef } from '../../voices/application/voice-ref.guard';
import { toBrandKitView, type BrandKitView } from './video.view';

export interface BrandKitInput {
  name?: string;
  logoAssetId?: number | null;
  logoPosition?: string;
  logoOpacity?: number;
  logoScale?: number;
  introAssetId?: number | null;
  outroAssetId?: number | null;
  primaryColor?: string | null;
  accentColor?: string | null;
  fontFamily?: string | null;
  defaultVoiceId?: string | null;
  isDefault?: boolean;
}

const NAME_MAX = 80;
const INCLUDE = {
  _count: { select: { videos: true } },
} satisfies Prisma.BrandKitInclude;

/** Reusable brand kits: a logo watermark, an intro and an outro from the library. */
@Injectable()
export class BrandKitsService {
  constructor(private readonly prisma: PrismaService) {}

  async list(ownerId: number): Promise<BrandKitView[]> {
    const rows = await this.prisma.brandKit.findMany({
      where: { ownerId },
      orderBy: { updatedAt: 'desc' },
      include: INCLUDE,
    });
    return rows.map(toBrandKitView);
  }

  async create(ownerId: number, input: BrandKitInput): Promise<BrandKitView> {
    const data = await this.validated(ownerId, input);
    if (data.isDefault) await this.clearDefault(ownerId);
    const row = await this.prisma.brandKit.create({
      data: { ownerId, ...data, name: data.name ?? 'Mi marca' },
      include: INCLUDE,
    });
    return toBrandKitView(row);
  }

  async update(
    ownerId: number,
    kitId: string,
    input: BrandKitInput,
  ): Promise<BrandKitView> {
    await this.requireOwned(ownerId, kitId);
    const data = await this.validated(ownerId, input);
    if (data.isDefault) await this.clearDefault(ownerId);
    const row = await this.prisma.brandKit.update({
      where: { id: kitId },
      data,
      include: INCLUDE,
    });
    return toBrandKitView(row);
  }

  async remove(ownerId: number, kitId: string): Promise<void> {
    await this.requireOwned(ownerId, kitId);
    await this.prisma.brandKit.delete({ where: { id: kitId } });
  }

  /** Only one kit is the default one. */
  private async clearDefault(ownerId: number): Promise<void> {
    await this.prisma.brandKit.updateMany({
      where: { ownerId, isDefault: true },
      data: { isDefault: false },
    });
  }

  private async requireOwned(ownerId: number, kitId: string) {
    const row = await this.prisma.brandKit.findFirst({
      where: { id: kitId, ownerId },
    });
    if (!row) throw new NotFoundException('Brand kit not found.');
    return row;
  }

  private async validated(ownerId: number, input: BrandKitInput) {
    const data: Prisma.BrandKitUncheckedUpdateInput & { name?: string } = {};
    if (input.name !== undefined) {
      const name = input.name.trim();
      if (!name) throw new BadRequestException('Ponle un nombre a la marca.');
      data.name = name.slice(0, NAME_MAX);
    }
    if (input.logoPosition !== undefined) {
      if (!(LOGO_POSITIONS as readonly string[]).includes(input.logoPosition)) {
        throw new BadRequestException(
          `Unknown logo position: ${input.logoPosition}.`,
        );
      }
      data.logoPosition = input.logoPosition;
    }
    if (input.logoOpacity !== undefined) data.logoOpacity = input.logoOpacity;
    if (input.logoScale !== undefined) data.logoScale = input.logoScale;
    if (input.logoAssetId !== undefined) {
      if (input.logoAssetId !== null)
        await this.requireAsset(
          ownerId,
          input.logoAssetId,
          ['IMAGE'],
          'el logo',
        );
      data.logoAssetId = input.logoAssetId;
    }
    for (const key of ['primaryColor', 'accentColor'] as const) {
      const value = input[key];
      if (value === undefined) continue;
      if (value !== null && !/^#[0-9a-fA-F]{6}$/.test(value)) {
        throw new BadRequestException('Los colores van como #rrggbb.');
      }
      data[key] = value;
    }
    if (input.fontFamily !== undefined) {
      if (
        input.fontFamily !== null &&
        !(CAPTION_FONTS as readonly string[]).includes(input.fontFamily)
      ) {
        throw new BadRequestException('Fuente desconocida.');
      }
      data.fontFamily = input.fontFamily;
    }
    if (input.defaultVoiceId !== undefined) {
      if (
        input.defaultVoiceId !== null &&
        !(await isOwnVoiceRef(this.prisma, ownerId, input.defaultVoiceId))
      ) {
        throw new BadRequestException('Voz desconocida.');
      }
      data.defaultVoiceId = input.defaultVoiceId;
    }
    if (input.isDefault !== undefined) data.isDefault = input.isDefault;
    for (const key of ['introAssetId', 'outroAssetId'] as const) {
      const value = input[key];
      if (value === undefined) continue;
      if (value !== null)
        await this.requireAsset(
          ownerId,
          value,
          ['IMAGE', 'VIDEO'],
          'la intro o el cierre',
        );
      data[key] = value;
    }
    return data as { name?: string } & Omit<
      Prisma.BrandKitUncheckedCreateInput,
      'ownerId' | 'name'
    >;
  }

  private async requireAsset(
    ownerId: number,
    assetId: number,
    kinds: string[],
    role: string,
  ) {
    const asset = await this.prisma.userAsset.findFirst({
      where: { id: assetId, userId: ownerId },
    });
    if (!asset || !kinds.includes(asset.kind)) {
      throw new BadRequestException(`Elige ${role} de tu biblioteca.`);
    }
  }
}
