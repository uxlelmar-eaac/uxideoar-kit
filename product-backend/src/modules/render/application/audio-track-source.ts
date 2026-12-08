import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../../common/infrastructure/database/prisma.service';
import { parseMix } from '../../audio-tracks/domain/audio-track';
import { parseCaptionWords } from '../../audio-tracks/domain/captions';
import type { RenderJobSource } from '../domain/render-job.type';

export type AudioTrackRenderInput = Pick<
  RenderJobSource,
  'audioTrackId' | 'voiceEnabled' | 'narrationAssetId' | 'musicAssetId' | 'musicVolume' | 'ducking' | 'captions'
>;

/** The background stem already carries the workshop's music level. */
const MIXED_BACKGROUND_VOLUME = 1;

/**
 * A workshop track as render input: its voice stem narrates, its background
 * stem plays under it at full level, and its word timings drive the subtitles.
 */
@Injectable()
export class AudioTrackSource {
  constructor(private readonly prisma: PrismaService) {}

  async resolve(ownerId: number, trackId: string): Promise<AudioTrackRenderInput> {
    const track = await this.prisma.audioTrack.findFirst({
      where: { id: trackId, ownerId },
      select: { id: true, voiceAssetId: true, bedAssetId: true, mix: true, captions: true },
    });
    if (!track) throw new NotFoundException('Audio track not found.');
    if (track.voiceAssetId === null) {
      throw new BadRequestException({
        code: 'AUDIO_TRACK_NOT_MIXED',
        message: 'La pista de voz y música aún no está mezclada: genera y mezcla la pista antes de renderizar.',
      });
    }
    return {
      audioTrackId: track.id,
      voiceEnabled: true,
      narrationAssetId: track.voiceAssetId,
      musicAssetId: track.bedAssetId,
      musicVolume: MIXED_BACKGROUND_VOLUME,
      ducking: parseMix(track.mix).ducking,
      captions: parseCaptionWords(track.captions),
    };
  }
}
