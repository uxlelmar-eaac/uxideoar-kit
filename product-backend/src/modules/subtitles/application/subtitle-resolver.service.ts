import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../../common/infrastructure/database/prisma.service';
import {
  captionStyleV1ToV2,
  classicSubtitleStyle,
  isCaptionStyleV1,
  type SubtitleRange,
  type SubtitleStyle,
} from '../../../shared/subtitle-style';
import {
  MAIN_SUBTITLE_STYLE_ID,
  withBurn,
  type RenderSubtitles,
  type RenderUserFont,
} from '../../render/domain/render-subtitles';
import { styleOfRow } from '../domain/subtitle-style.view';
import { SubtitleLinkRepository } from '../infrastructure/subtitle-link.repository';
import { isSubtitleSchemaMissing } from '../infrastructure/subtitle-migration';

export interface KitForSubtitles {
  readonly id: string;
  readonly fontFamily: string | null;
  readonly accentColor: string | null;
}

export interface VideoForSubtitles {
  readonly id: string;
  readonly captionStyle: unknown;
}

/** A kit with font or accent and no style of its own: Clásico in its font and colour. */
export const kitFlavouredClassic = (
  kit: KitForSubtitles | null,
): SubtitleStyle => {
  const classic = classicSubtitleStyle();
  if (!kit || (!kit.fontFamily && !kit.accentColor)) return classic;
  return {
    ...classic,
    text: {
      ...classic.text,
      ...(kit.fontFamily
        ? { font: { source: 'kit' as const, id: 'kit' } }
        : {}),
    },
    active: kit.accentColor
      ? { ...classic.active, color: kit.accentColor }
      : classic.active,
  };
};

/**
 * Resolves the subtitles a render burns, when it is queued (PLAN-SUBTITULOS):
 * the video's style, else its kit's, else the first-version caption style,
 * else Clásico (in the kit font). Works before the migration: anything from
 * the new tables is simply absent then.
 */
@Injectable()
export class SubtitleResolver {
  constructor(
    private readonly prisma: PrismaService,
    private readonly links: SubtitleLinkRepository,
  ) {}

  private async tolerant<T>(query: () => Promise<T>, fallback: T): Promise<T> {
    try {
      return await query();
    } catch (error) {
      if (isSubtitleSchemaMissing(error)) return fallback;
      throw error;
    }
  }

  private styleById(
    ownerId: number,
    id: string | null,
  ): Promise<SubtitleStyle | null> {
    if (!id) return Promise.resolve(null);
    return this.tolerant(async () => {
      const row = await this.prisma.subtitleStyle.findUnique({ where: { id } });
      return row && (row.ownerId === null || row.ownerId === ownerId)
        ? styleOfRow(row)
        : null;
    }, null);
  }

  private userFonts(ownerId: number): Promise<RenderUserFont[]> {
    return this.tolerant(async () => {
      const rows = await this.prisma.subtitleFont.findMany({
        where: { ownerId },
      });
      return rows.map(row => ({
        id: row.id,
        family: row.family,
        weight: row.weight,
        italic: row.italic,
        fileKey: row.fileKey,
        ownerId,
      }));
    }, []);
  }

  private async kitStyle(
    ownerId: number,
    kit: KitForSubtitles | null,
  ): Promise<SubtitleStyle | null> {
    return kit
      ? this.styleById(ownerId, await this.links.kitStyleId(kit.id))
      : null;
  }

  private async assemble(
    ownerId: number,
    main: SubtitleStyle,
    kit: KitForSubtitles | null,
    ranges: readonly SubtitleRange[] = [],
  ): Promise<RenderSubtitles> {
    const styles: Record<string, SubtitleStyle> = {
      [MAIN_SUBTITLE_STYLE_ID]: main,
    };
    const kept: SubtitleRange[] = [];
    for (const range of ranges) {
      if (!styles[range.styleId]) {
        const style = await this.styleById(ownerId, range.styleId);
        if (!style) continue;
        styles[range.styleId] = style;
      }
      kept.push(range);
    }
    return {
      version: 2,
      mainStyleId: MAIN_SUBTITLE_STYLE_ID,
      styles,
      ranges: kept,
      kitFontFamily: kit?.fontFamily ?? null,
      userFonts: await this.userFonts(ownerId),
    };
  }

  /** Studio renders without a video: the kit style or Clásico in the kit font. */
  async forKit(
    ownerId: number,
    kit: KitForSubtitles | null,
  ): Promise<RenderSubtitles> {
    const main =
      (await this.kitStyle(ownerId, kit)) ?? kitFlavouredClassic(kit);
    return this.assemble(ownerId, main, kit);
  }

  async forVideo(
    ownerId: number,
    video: VideoForSubtitles,
    kit: KitForSubtitles | null,
  ): Promise<RenderSubtitles> {
    const link = await this.links.videoLink(video.id);
    const linked = await this.styleById(ownerId, link?.styleId ?? null);
    const legacy = isCaptionStyleV1(video.captionStyle)
      ? captionStyleV1ToV2(video.captionStyle)
      : null;
    const main =
      linked ??
      (await this.kitStyle(ownerId, kit)) ??
      legacy ??
      kitFlavouredClassic(kit);
    const subtitles = await this.assemble(
      ownerId,
      main,
      kit,
      link?.ranges ?? [],
    );
    const burn = link?.burn ?? null;
    return burn === null ? subtitles : withBurn(subtitles, burn);
  }
}
