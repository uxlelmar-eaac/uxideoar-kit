import { BadRequestException, Injectable, Logger } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../../common/infrastructure/database/prisma.service';
import { AssetService } from '../../assets/application/asset.service';
import { audioAssetName } from '../../ai/domain/audio-generation';
import { parseMix, parseTrackBlocks, parseVoiceSettings } from '../domain/audio-track';
import { parseCaptionWords, timelineLengthMs, trackCaptions } from '../domain/captions';
import { AudioScratch } from '../infrastructure/audio-scratch';
import { buildBedStemArgs, buildPreviewArgs, buildVoiceStemArgs, type PlacedClip } from '../infrastructure/ffmpeg-audio-mix';
import { timelineOf } from './audio-track.view';

const ACTIVE_RENDER_STATUSES = ['QUEUED', 'RUNNING'] as const;

/**
 * Turns the chosen takes, the music and the effects into what a video needs:
 * a voice stem, a background stem, a preview of both and the word timings.
 */
@Injectable()
export class AudioMixerService {
  private readonly logger = new Logger(AudioMixerService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly assets: AssetService,
  ) {}

  async mix(ownerId: number, trackId: string): Promise<void> {
    const row = await this.prisma.audioTrack.findFirstOrThrow({
      where: { id: trackId, ownerId },
      include: { takes: true, cues: true },
    });
    const blocks = parseTrackBlocks(row.blocks);
    const mix = parseMix(row.mix);
    const chosen = row.takes.filter((take) => take.chosen);
    const missing = blocks.filter((block) => !chosen.some((take) => take.blockId === block.id));
    if (blocks.length === 0) throw new BadRequestException('La pista no tiene bloques que narrar.');
    if (missing.length > 0) {
      throw new BadRequestException(`Faltan ${missing.length} tomas de voz: genera todas antes de mezclar.`);
    }
    const timeline = timelineOf(blocks, row.takes, mix, parseVoiceSettings(row.voiceSettings));
    const lengthMs = timelineLengthMs(timeline);
    const startOf = new Map(timeline.map((entry) => [entry.blockId, entry.startMs]));
    const scratch = await AudioScratch.open();
    try {
      const fetch = async (assetId: number, name: string) =>
        scratch.write(name, (await this.assets.content(ownerId, assetId)).bytes);

      const takes: PlacedClip[] = [];
      for (const entry of timeline) {
        const take = chosen.find((item) => item.id === entry.takeId)!;
        takes.push({ path: await fetch(take.assetId, `take-${take.id}.mp3`), startMs: entry.startMs });
      }
      const effects: PlacedClip[] = [];
      for (const cue of row.cues) {
        if (cue.assetId === null) continue;
        const blockStart = cue.blockId ? (startOf.get(cue.blockId) ?? 0) : 0;
        effects.push({
          path: await fetch(cue.assetId, `fx-${cue.id}.mp3`),
          startMs: Math.min(lengthMs, blockStart + cue.offsetMs),
          gain: cue.gain,
        });
      }
      const musicPath = row.musicAssetId === null ? null : await fetch(row.musicAssetId, 'music.mp3');

      const voicePath = scratch.path('voice.mp3');
      await scratch.ffmpeg(buildVoiceStemArgs({ takes, voiceGain: mix.voiceGain, lengthMs, outputPath: voicePath }));
      const bedPath = scratch.path('bed.mp3');
      const bedArgs = buildBedStemArgs({ ...mix, musicPath, effects, lengthMs, outputPath: bedPath });
      if (bedArgs) await scratch.ffmpeg(bedArgs);
      const previewPath = scratch.path('preview.mp3');
      if (bedArgs) {
        await scratch.ffmpeg(buildPreviewArgs({ voicePath, bedPath, ducking: mix.ducking, outputPath: previewPath }));
      }

      const voice = await this.assets.store(ownerId, await scratch.read(voicePath), audioAssetName('voz', row.title), {
        origin: 'voice',
        prompt: row.title,
      });
      const bed = bedArgs
        ? await this.assets.store(ownerId, await scratch.read(bedPath), audioAssetName('fondo', row.title), { origin: 'mix', prompt: row.title })
        : null;
      const preview = bedArgs
        ? await this.assets.store(ownerId, await scratch.read(previewPath), audioAssetName('mezcla', row.title), { origin: 'mix', prompt: row.title })
        : voice;
      const words = new Map(row.takes.map((take) => [take.id, parseCaptionWords(take.alignment)]));
      await this.prisma.audioTrack.update({
        where: { id: trackId },
        data: {
          voiceAssetId: voice.id,
          bedAssetId: bed?.id ?? null,
          previewAssetId: preview.id,
          captions: trackCaptions(timeline, words) as unknown as Prisma.InputJsonValue,
          status: 'READY',
          lastError: null,
        },
      });
      await this.removeReplaced(ownerId, [row.voiceAssetId, row.bedAssetId, row.previewAssetId], [voice.id, bed?.id]);
    } finally {
      await scratch.dispose();
    }
  }

  /** Old stems leave the library unless a render still waiting for them uses them. */
  private async removeReplaced(
    ownerId: number,
    previous: ReadonlyArray<number | null>,
    kept: ReadonlyArray<number | undefined>,
  ): Promise<void> {
    const candidates = [...new Set(previous.filter((id): id is number => id !== null && !kept.includes(id)))];
    if (candidates.length === 0) return;
    const busy = await this.prisma.renderJob.findMany({
      where: {
        ownerId,
        status: { in: [...ACTIVE_RENDER_STATUSES] },
        OR: [{ narrationAssetId: { in: candidates } }, { musicAssetId: { in: candidates } }],
      },
      select: { narrationAssetId: true, musicAssetId: true },
    });
    const inUse = new Set(busy.flatMap((job) => [job.narrationAssetId, job.musicAssetId]));
    for (const id of candidates.filter((candidate) => !inUse.has(candidate))) {
      await this.assets.remove(ownerId, id).catch((error: unknown) => {
        this.logger.warn(`Could not remove replaced stem ${id}: ${error instanceof Error ? error.message : String(error)}`);
      });
    }
  }
}
