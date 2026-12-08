import type { Prisma } from '@prisma/client';
import {
  parseBrand,
  parseClipRange,
  parseCover,
  parseQuality,
} from '../domain/render-finish';
import type { RenderJobSource } from '../domain/render-job.type';
import { parseRenderSubtitles } from '../domain/render-subtitles';
import { parseAnimation } from '../domain/scene-animation';

type FinishSource = Pick<
  RenderJobSource,
  'quality' | 'captionStyle' | 'brand' | 'cover' | 'clipRange' | 'animation'
>;

interface FinishColumns {
  quality: Prisma.JsonValue | null;
  captionStyle: Prisma.JsonValue | null;
  brand: Prisma.JsonValue | null;
  cover: Prisma.JsonValue | null;
  clipRange: Prisma.JsonValue | null;
  animation?: Prisma.JsonValue | null;
}

const json = (value: unknown) =>
  value ? (value as Prisma.InputJsonValue) : undefined;

/** The finishing options of a job, as `render_jobs` columns. */
export const finishColumnsOf = (source: FinishSource) => ({
  quality: json(source.quality),
  captionStyle: json(source.captionStyle),
  brand: json(source.brand),
  cover: json(source.cover),
  clipRange: json(source.clipRange),
  animation: json(source.animation),
});

/** Back from the row; absent or malformed values stay absent so older jobs read as before. */
export const finishSourceOf = (row: FinishColumns): FinishSource => {
  const finish: FinishSource = {
    quality: parseQuality(row.quality),
    captionStyle: parseRenderSubtitles(row.captionStyle),
    brand: parseBrand(row.brand),
    cover: parseCover(row.cover),
    clipRange: parseClipRange(row.clipRange),
    animation: parseAnimation(row.animation ?? null),
  };
  const present: FinishSource = Object.fromEntries(
    Object.entries(finish).filter(([, value]) => value !== null),
  );
  return present;
};
