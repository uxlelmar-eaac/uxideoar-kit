import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../../common/infrastructure/database/prisma.service';
import type { SubtitleRange } from '../../../shared/subtitle-style';
import { isSubtitleSchemaMissing } from './subtitle-migration';

export interface VideoSubtitleLink {
  readonly styleId: string | null;
  readonly ranges: readonly SubtitleRange[];
  /** Burn switch of the video; null follows the style. */
  readonly burn?: boolean | null;
}

const rangesOf = (value: unknown): SubtitleRange[] =>
  Array.isArray(value)
    ? value.filter(
        (range): range is SubtitleRange =>
          typeof range === 'object' &&
          range !== null &&
          Number.isInteger((range as SubtitleRange).fromCue) &&
          Number.isInteger((range as SubtitleRange).toCue) &&
          typeof (range as SubtitleRange).styleId === 'string',
      )
    : [];

/**
 * `videos.subtitleStyleId/subtitleRanges` and `brand_kits.subtitleStyleId`
 * through raw SQL: the Prisma client omits them so videos and kits keep
 * working before the migration. Reads answer null while it is pending;
 * writes throw (the caller's interceptor turns that into a 503).
 */
@Injectable()
export class SubtitleLinkRepository {
  constructor(private readonly prisma: PrismaService) {}

  private async orNull<T>(query: () => Promise<T>): Promise<T | null> {
    try {
      return await query();
    } catch (error) {
      if (isSubtitleSchemaMissing(error)) return null;
      throw error;
    }
  }

  async videoLink(videoId: string): Promise<VideoSubtitleLink | null> {
    const rows = await this.orNull(
      () =>
        this.prisma.$queryRaw<
          { styleId: string | null; ranges: unknown; burn: boolean | null }[]
        >`
        SELECT "subtitleStyleId" AS "styleId", "subtitleRanges" AS "ranges", "subtitleBurn" AS "burn"
        FROM "videos" WHERE "id" = ${videoId}`,
    );
    if (!rows || rows.length === 0) return null;
    return {
      styleId: rows[0].styleId,
      ranges: rangesOf(rows[0].ranges),
      burn: rows[0].burn,
    };
  }

  /**
   * Links the style and ranges. A choice made by the user also clears the
   * first-version caption style, so the boot backfill leaves the video alone.
   */
  async setVideoLink(
    videoId: string,
    link: VideoSubtitleLink,
    clearLegacy = true,
  ): Promise<void> {
    const ranges = JSON.stringify(link.ranges);
    if (clearLegacy)
      await this.prisma.$executeRaw`
        UPDATE "videos" SET "subtitleStyleId" = ${link.styleId}, "subtitleRanges" = ${ranges}::jsonb,
          "subtitleBurn" = ${link.burn ?? null}, "captionStyle" = NULL, "updatedAt" = NOW()
        WHERE "id" = ${videoId}`;
    else
      await this.prisma.$executeRaw`
        UPDATE "videos" SET "subtitleStyleId" = ${link.styleId}, "subtitleRanges" = ${ranges}::jsonb WHERE "id" = ${videoId}`;
  }

  async kitStyleId(kitId: string): Promise<string | null> {
    const rows = await this.orNull(
      () =>
        this.prisma.$queryRaw<{ styleId: string | null }[]>`
        SELECT "subtitleStyleId" AS "styleId" FROM "brand_kits" WHERE "id" = ${kitId}`,
    );
    return rows?.[0]?.styleId ?? null;
  }

  async setKitStyle(kitId: string, styleId: string | null): Promise<void> {
    await this.prisma.$executeRaw`
      UPDATE "brand_kits" SET "subtitleStyleId" = ${styleId}, "updatedAt" = NOW() WHERE "id" = ${kitId}`;
  }

  /** Videos of the owner that use the style as main style or in a range. */
  async videosUsing(ownerId: number, styleId: string): Promise<string[]> {
    const like = JSON.stringify([{ styleId }]);
    const rows = await this.prisma.$queryRaw<{ id: string }[]>`
      SELECT "id" FROM "videos"
      WHERE "ownerId" = ${ownerId} AND ("subtitleStyleId" = ${styleId} OR "subtitleRanges" @> ${like}::jsonb)`;
    return rows.map(row => row.id);
  }

  /** Usage per style for the gallery: how many of the owner's videos use each. */
  async usageCounts(ownerId: number): Promise<Map<string, number>> {
    const rows = await this.orNull(() =>
      this.prisma.$queryRaw<{ styleId: string; count: bigint }[]>(Prisma.sql`
        SELECT u."styleId", COUNT(DISTINCT u."videoId") AS "count" FROM (
          SELECT "id" AS "videoId", "subtitleStyleId" AS "styleId" FROM "videos"
            WHERE "ownerId" = ${ownerId} AND "subtitleStyleId" IS NOT NULL
          UNION ALL
          SELECT v."id", r->>'styleId' FROM "videos" v, jsonb_array_elements(COALESCE(v."subtitleRanges", '[]'::jsonb)) r
            WHERE v."ownerId" = ${ownerId}
        ) u GROUP BY u."styleId"`),
    );
    return new Map((rows ?? []).map(row => [row.styleId, Number(row.count)]));
  }

  /** Moves every link from one style to another (reset of an edited system style). */
  async relink(
    ownerId: number,
    fromStyleId: string,
    toStyleId: string,
  ): Promise<void> {
    await this.prisma.$executeRaw`
      UPDATE "videos" SET "subtitleStyleId" = ${toStyleId} WHERE "ownerId" = ${ownerId} AND "subtitleStyleId" = ${fromStyleId}`;
    await this.prisma.$executeRaw`
      UPDATE "videos" v SET "subtitleRanges" = (
        SELECT jsonb_agg(CASE WHEN r->>'styleId' = ${fromStyleId} THEN jsonb_set(r, '{styleId}', to_jsonb(${toStyleId}::text)) ELSE r END)
        FROM jsonb_array_elements(v."subtitleRanges") r)
      WHERE v."ownerId" = ${ownerId} AND jsonb_typeof(v."subtitleRanges") = 'array' AND jsonb_array_length(v."subtitleRanges") > 0`;
    await this.prisma.$executeRaw`
      UPDATE "brand_kits" SET "subtitleStyleId" = ${toStyleId} WHERE "ownerId" = ${ownerId} AND "subtitleStyleId" = ${fromStyleId}`;
  }
}
