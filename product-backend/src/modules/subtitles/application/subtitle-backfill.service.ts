import {
  Injectable,
  Logger,
  type OnApplicationBootstrap,
} from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import { PrismaService } from '../../../common/infrastructure/database/prisma.service';
import {
  captionStyleV1ToV2,
  isCaptionStyleV1,
  SYSTEM_SUBTITLE_STYLES,
  subtitleStyleKey,
} from '../../../shared/subtitle-style';
import { SUBTITLE_STYLE_NAME_MAX } from '../domain/subtitle-style.view';
import { SubtitleLinkRepository } from '../infrastructure/subtitle-link.repository';
import { isSubtitleSchemaMissing } from '../infrastructure/subtitle-migration';
import { kitFlavouredClassic } from './subtitle-resolver.service';

const nameOf = (text: string): string => text.slice(0, SUBTITLE_STYLE_NAME_MAX);

/**
 * Data side of the migration, at boot and idempotent: seeds the system styles
 * and turns each first-version caption style into a gallery style linked to
 * its videos; kits with font or accent get their style. Skipped (with a log
 * line) while the migration is pending.
 */
@Injectable()
export class SubtitleBackfillService implements OnApplicationBootstrap {
  private readonly logger = new Logger(SubtitleBackfillService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly links: SubtitleLinkRepository,
  ) {}

  onApplicationBootstrap(): void {
    if (process.env.NODE_ENV === 'test') return;
    void this.run().catch((error: unknown) => {
      if (isSubtitleSchemaMissing(error))
        this.logger.warn(
          'Subtitle styles migration pending: backfill skipped.',
        );
      else this.logger.error(`Subtitle backfill failed: ${String(error)}`);
    });
  }

  async run(): Promise<{ videos: number; kits: number }> {
    await this.seedSystemStyles();
    return {
      videos: await this.convertVideos(),
      kits: await this.convertKits(),
    };
  }

  async seedSystemStyles(): Promise<void> {
    for (const system of SYSTEM_SUBTITLE_STYLES) {
      const style = system.style as unknown as Prisma.InputJsonValue;
      await this.prisma.subtitleStyle.upsert({
        where: { systemKey: system.key },
        create: { systemKey: system.key, name: system.name, style },
        update: { name: system.name, style },
      });
    }
  }

  private async convertVideos(): Promise<number> {
    const videos = await this.prisma.$queryRaw<
      { id: string; ownerId: number; title: string; captionStyle: unknown }[]
    >`
      SELECT "id", "ownerId", "title", "captionStyle" FROM "videos"
      WHERE "captionStyle" IS NOT NULL AND "subtitleStyleId" IS NULL ORDER BY "createdAt"`;
    const created = new Map<string, string>();
    let linked = 0;
    for (const video of videos) {
      if (!isCaptionStyleV1(video.captionStyle)) continue;
      const style = captionStyleV1ToV2(video.captionStyle);
      const key = `${video.ownerId}:${subtitleStyleKey(style)}`;
      let styleId = created.get(key);
      if (!styleId) {
        const row = await this.prisma.subtitleStyle.create({
          data: {
            ownerId: video.ownerId,
            name: nameOf(`Estilo de «${video.title}»`),
            style,
          },
        });
        styleId = row.id;
        created.set(key, styleId);
      }
      await this.links.setVideoLink(video.id, { styleId, ranges: [] }, false);
      linked += 1;
    }
    return linked;
  }

  private async convertKits(): Promise<number> {
    const kits = await this.prisma.$queryRaw<
      {
        id: string;
        ownerId: number;
        name: string;
        fontFamily: string | null;
        accentColor: string | null;
      }[]
    >`
      SELECT "id", "ownerId", "name", "fontFamily", "accentColor" FROM "brand_kits"
      WHERE "subtitleStyleId" IS NULL AND ("fontFamily" IS NOT NULL OR "accentColor" IS NOT NULL)`;
    for (const kit of kits) {
      const row = await this.prisma.subtitleStyle.create({
        data: {
          ownerId: kit.ownerId,
          name: nameOf(`Estilo del kit «${kit.name}»`),
          style: kitFlavouredClassic(kit),
        },
      });
      await this.links.setKitStyle(kit.id, row.id);
    }
    return kits.length;
  }
}
