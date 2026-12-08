import { Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { z } from 'zod';
import { PrismaService } from '../../../common/infrastructure/database/prisma.service';
import { parseMix, parseMusicPlan, parseTrackBlocks, parseVoiceSettings } from '../domain/audio-track';
import type { AudioTrackDetailView } from './audio-track.view';
import { AudioTracksService } from './audio-tracks.service';

export const AUDIO_VERSION_ORIGINS = ['manual', 'generate', 'restore'] as const;
export type AudioVersionOrigin = (typeof AUDIO_VERSION_ORIGINS)[number];

const MAX_VERSIONS = 30;

const snapshotSchema = z.object({
  blocks: z.unknown(),
  engine: z.string().default('edge'),
  voiceId: z.string().nullable().default(null),
  voiceSettings: z.unknown(),
  mix: z.unknown(),
  musicPlan: z.unknown(),
  musicAssetId: z.number().int().nullable().default(null),
  chosenTakeIds: z.array(z.string()).default([]),
  cues: z
    .array(
      z.object({
        blockId: z.string().nullable(),
        offsetMs: z.number().int(),
        durationMs: z.number().int().nullable(),
        prompt: z.string(),
        assetId: z.number().int().nullable(),
        gain: z.number(),
      }),
    )
    .default([]),
});
type TrackSnapshot = z.infer<typeof snapshotSchema>;

export interface AudioVersionView {
  id: string;
  label: string;
  origin: string;
  blockCount: number;
  effectCount: number;
  hasMusic: boolean;
  createdAt: string;
}

/** Saved states of a track: blocks, chosen takes, effects, music, mix and voice. */
@Injectable()
export class AudioVersionsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly tracks: AudioTracksService,
  ) {}

  async list(ownerId: number, trackId: string): Promise<AudioVersionView[]> {
    await this.tracks.requireOwned(ownerId, trackId);
    const rows = await this.prisma.audioTrackVersion.findMany({
      where: { trackId },
      orderBy: { createdAt: 'desc' },
      take: MAX_VERSIONS,
    });
    return rows.map((row) => {
      const snapshot = snapshotSchema.safeParse(row.snapshot);
      const data = snapshot.success ? snapshot.data : null;
      return {
        id: row.id,
        label: row.label,
        origin: row.origin,
        blockCount: parseTrackBlocks(data?.blocks).length,
        effectCount: data?.cues.length ?? 0,
        hasMusic: Boolean(data?.musicAssetId),
        createdAt: row.createdAt.toISOString(),
      };
    });
  }

  async save(ownerId: number, trackId: string, label?: string): Promise<AudioVersionView[]> {
    await this.tracks.requireOwned(ownerId, trackId);
    await this.snapshot(trackId, { origin: 'manual', label: label?.trim() || 'Versión guardada' });
    return this.list(ownerId, trackId);
  }

  /** Keeps the current state; a track with no blocks yet has nothing worth keeping. */
  async snapshot(trackId: string, meta: { origin: AudioVersionOrigin; label: string }): Promise<void> {
    const row = await this.prisma.audioTrack.findUniqueOrThrow({
      where: { id: trackId },
      include: { takes: { where: { chosen: true }, select: { id: true } }, cues: true },
    });
    const blocks = parseTrackBlocks(row.blocks);
    if (blocks.length === 0) return;
    const snapshot: TrackSnapshot = {
      blocks,
      engine: row.engine,
      voiceId: row.voiceId,
      voiceSettings: parseVoiceSettings(row.voiceSettings),
      mix: parseMix(row.mix),
      musicPlan: parseMusicPlan(row.musicPlan),
      musicAssetId: row.musicAssetId,
      chosenTakeIds: row.takes.map((take) => take.id),
      cues: row.cues.map(({ blockId, offsetMs, durationMs, prompt, assetId, gain }) => ({
        blockId,
        offsetMs,
        durationMs,
        prompt,
        assetId,
        gain,
      })),
    };
    await this.prisma.audioTrackVersion.create({
      data: {
        trackId,
        origin: meta.origin,
        label: meta.label.slice(0, 120),
        snapshot: snapshot as unknown as Prisma.InputJsonValue,
      },
    });
  }

  /** Puts a version back; takes deleted since then simply stay unchosen. */
  async restore(ownerId: number, trackId: string, versionId: string): Promise<AudioTrackDetailView> {
    await this.tracks.requireOwned(ownerId, trackId);
    const version = await this.prisma.audioTrackVersion.findFirst({ where: { id: versionId, trackId } });
    const parsed = version ? snapshotSchema.safeParse(version.snapshot) : null;
    if (!version || !parsed?.success) throw new NotFoundException('Version not found.');
    const data = parsed.data;
    await this.snapshot(trackId, { origin: 'restore', label: `Antes de restaurar «${version.label}»` });
    const cueAssetIds = data.cues.flatMap((cue) => (cue.assetId === null ? [] : [cue.assetId]));
    const stillThere = new Set(
      (
        await this.prisma.userAsset.findMany({
          where: { id: { in: cueAssetIds }, userId: ownerId },
          select: { id: true },
        })
      ).map((asset) => asset.id),
    );
    const cues = data.cues.map((cue) => ({
      ...cue,
      assetId: cue.assetId !== null && stillThere.has(cue.assetId) ? cue.assetId : null,
      trackId,
      kind: 'sfx',
    }));
    await this.prisma.$transaction([
      this.prisma.audioTake.updateMany({ where: { trackId }, data: { chosen: false } }),
      this.prisma.audioTake.updateMany({ where: { trackId, id: { in: data.chosenTakeIds } }, data: { chosen: true } }),
      this.prisma.audioCue.deleteMany({ where: { trackId } }),
      this.prisma.audioCue.createMany({ data: cues }),
      this.prisma.audioTrack.update({
        where: { id: trackId },
        data: {
          blocks: parseTrackBlocks(data.blocks) as unknown as Prisma.InputJsonValue,
          engine: data.engine,
          voiceId: data.voiceId,
          voiceSettings: parseVoiceSettings(data.voiceSettings) as unknown as Prisma.InputJsonValue,
          mix: parseMix(data.mix) as unknown as Prisma.InputJsonValue,
          musicPlan: parseMusicPlan(data.musicPlan) as unknown as Prisma.InputJsonValue,
          musicAssetId: await this.existingAsset(ownerId, data.musicAssetId),
          status: 'DRAFT',
        },
      }),
    ]);
    return this.tracks.get(ownerId, trackId);
  }

  private async existingAsset(ownerId: number, assetId: number | null): Promise<number | null> {
    if (assetId === null) return null;
    const asset = await this.prisma.userAsset.findFirst({ where: { id: assetId, userId: ownerId }, select: { id: true } });
    return asset?.id ?? null;
  }
}
