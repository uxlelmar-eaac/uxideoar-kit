import type { Prisma } from '@prisma/client';
import type { RenderCaptionWord, RenderJobSource } from '../domain/render-job.type';

type AudioSource = Pick<RenderJobSource, 'audioTrackId' | 'musicVolume' | 'ducking' | 'captions'>;

interface AudioColumns {
  audioTrackId: string | null;
  musicVolume: number | null;
  ducking: boolean | null;
  captions: Prisma.JsonValue | null;
}

const isCaptionWord = (value: unknown): value is RenderCaptionWord =>
  typeof value === 'object' &&
  value !== null &&
  typeof (value as RenderCaptionWord).text === 'string' &&
  typeof (value as RenderCaptionWord).startMs === 'number' &&
  typeof (value as RenderCaptionWord).endMs === 'number';

/** The workshop audio fields of a job, as `render_jobs` columns. */
export const audioColumnsOf = (source: AudioSource) => ({
  audioTrackId: source.audioTrackId ?? null,
  musicVolume: source.musicVolume ?? null,
  ducking: source.ducking ?? null,
  captions: source.captions?.length ? (source.captions as unknown as Prisma.InputJsonValue) : undefined,
});

/** Back from the row; absent values stay absent so older jobs read exactly as before. */
export const audioSourceOf = (row: AudioColumns): AudioSource => {
  const captions = Array.isArray(row.captions) ? (row.captions as unknown[]).filter(isCaptionWord) : [];
  return {
    ...(row.audioTrackId == null ? {} : { audioTrackId: row.audioTrackId }),
    ...(row.musicVolume == null ? {} : { musicVolume: row.musicVolume }),
    ...(row.ducking == null ? {} : { ducking: row.ducking }),
    ...(captions.length === 0 ? {} : { captions }),
  };
};
