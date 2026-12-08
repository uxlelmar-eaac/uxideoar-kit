import { BadRequestException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma, type AudioTrack } from '@prisma/client';
import { PrismaService } from '../../../common/infrastructure/database/prisma.service';
import { AssetService } from '../../assets/application/asset.service';
import { AudioGenerationService } from '../../ai/application/audio-generation.service';
import { audioAssetName } from '../../ai/domain/audio-generation';
import { narrationVoiceOrDefault } from '../../render/domain/render-job.type';
import { isNarrationVoiceRef } from '../../voices/domain/voice-profile';
import { VOICE_ENGINE, type VoiceEngine } from '../../render/infrastructure/edge-tts.voice-engine';
import { RunProgress } from '../../research/application/run-progress';
import { messageOf } from '../../scripts/application/script-writing';
import { isAudioEngine, parseTrackBlocks, parseVoiceSettings, type TrackBlock } from '../domain/audio-track';
import {
  wordsFromCharacters,
  wordsFromSubtitles,
  wordsSpreadOver,
  type CaptionWord,
} from '../domain/captions';
import { edgeProsody, narrationForEngine, plainNarration } from '../domain/narration-markup';
import { AudioScratch } from '../infrastructure/audio-scratch';
import { AudioMixerService } from './audio-mixer.service';
import type { AudioTrackDetailView } from './audio-track.view';
import { AudioTracksService } from './audio-tracks.service';
import { AudioVersionsService } from './audio-versions.service';

const DEFAULT_EDGE_VOICE = 'es-MX-JorgeNeural';
const MAX_ERROR_CHARS = 500;

interface RecordedTake {
  assetId: number;
  durationMs: number;
  words: CaptionWord[];
  voiceId: string;
}

/** Narrates blocks one take at a time, or the whole track and its mix in one run. */
@Injectable()
export class AudioGeneratorService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly tracks: AudioTracksService,
    private readonly assets: AssetService,
    private readonly audio: AudioGenerationService,
    private readonly mixer: AudioMixerService,
    private readonly versions: AudioVersionsService,
    @Inject(VOICE_ENGINE) private readonly voiceEngine: VoiceEngine,
  ) {}

  /** A new take of one block; it becomes the chosen one and the previous takes stay to compare. */
  async generateTake(ownerId: number, trackId: string, blockId: string): Promise<AudioTrackDetailView> {
    const row = await this.tracks.requireOwned(ownerId, trackId);
    const block = parseTrackBlocks(row.blocks).find((item) => item.id === blockId);
    if (!block) throw new NotFoundException('That block is not in the track.');
    await this.record(ownerId, row, block);
    await this.prisma.audioTrack.update({ where: { id: trackId }, data: { status: 'DRAFT', lastError: null } });
    return this.tracks.get(ownerId, trackId);
  }

  async chooseTake(ownerId: number, trackId: string, takeId: string): Promise<AudioTrackDetailView> {
    await this.tracks.requireOwned(ownerId, trackId);
    const take = await this.prisma.audioTake.findFirst({ where: { id: takeId, trackId } });
    if (!take) throw new NotFoundException('Take not found.');
    await this.prisma.$transaction([
      this.prisma.audioTake.updateMany({ where: { trackId, blockId: take.blockId }, data: { chosen: false } }),
      this.prisma.audioTake.update({ where: { id: takeId }, data: { chosen: true } }),
      this.prisma.audioTrack.update({ where: { id: trackId }, data: { status: 'DRAFT' } }),
    ]);
    return this.tracks.get(ownerId, trackId);
  }

  async deleteTake(ownerId: number, trackId: string, takeId: string): Promise<AudioTrackDetailView> {
    await this.tracks.requireOwned(ownerId, trackId);
    const take = await this.prisma.audioTake.findFirst({ where: { id: takeId, trackId } });
    if (!take) throw new NotFoundException('Take not found.');
    await this.prisma.audioTake.delete({ where: { id: takeId } });
    if (take.chosen) {
      const latest = await this.prisma.audioTake.findFirst({
        where: { trackId, blockId: take.blockId },
        orderBy: { createdAt: 'desc' },
      });
      if (latest) await this.prisma.audioTake.update({ where: { id: latest.id }, data: { chosen: true } });
      await this.prisma.audioTrack.update({ where: { id: trackId }, data: { status: 'DRAFT' } });
    }
    await this.assets.remove(ownerId, take.assetId).catch(() => undefined);
    return this.tracks.get(ownerId, trackId);
  }

  /**
   * Narrates every block without an up-to-date chosen take, then mixes. Runs
   * inside the request and logs each step in `progress` for the polling workshop.
   */
  async generateAll(ownerId: number, trackId: string): Promise<AudioTrackDetailView> {
    const row = await this.tracks.requireOwned(ownerId, trackId);
    const blocks = parseTrackBlocks(row.blocks);
    if (blocks.length === 0) throw new BadRequestException('La pista no tiene bloques que narrar.');
    await this.versions.snapshot(trackId, { origin: 'generate', label: 'Antes de generar todo' });
    await this.prisma.audioTrack.update({
      where: { id: trackId },
      data: { status: 'GENERATING', lastError: null, progress: [] },
    });
    const progress = new RunProgress(
      (steps) =>
        this.prisma.audioTrack.update({
          where: { id: trackId },
          data: { progress: steps as unknown as Prisma.InputJsonValue },
        }),
      `audio track ${trackId}`,
    );
    try {
      const chosen = await this.prisma.audioTake.findMany({ where: { trackId, chosen: true } });
      const pending = blocks.filter(
        (block) => !chosen.some((take) => take.blockId === block.id && take.text === block.text),
      );
      progress.note(
        `Voz: ${engineLabel(row.engine)}`,
        pending.length === 0 ? 'Todas las tomas están al día' : `${pending.length} de ${blocks.length} bloques por narrar`,
      );
      for (const block of pending) {
        const step = progress.step(`Narrando el bloque ${blocks.indexOf(block) + 1} de ${blocks.length}`);
        try {
          const take = await this.record(ownerId, row, block);
          step.done(`${(take.durationMs / 1000).toFixed(1)} s · ${take.words.length} palabras con tiempo`);
        } catch (error) {
          step.fail(messageOf(error).slice(0, 300));
          throw error;
        }
      }
      const mixing = progress.step('Mezclando voz, música y efectos');
      try {
        await this.mixer.mix(ownerId, trackId);
        mixing.done('Voz y fondo listos para el video');
      } catch (error) {
        mixing.fail(messageOf(error).slice(0, 300));
        throw error;
      }
      progress.note('Pista lista');
      await progress.flush();
      return this.tracks.get(ownerId, trackId);
    } catch (error) {
      progress.note('La generación se detuvo', messageOf(error).slice(0, 300));
      await progress.flush();
      await this.prisma.audioTrack.update({
        where: { id: trackId },
        data: { status: 'DRAFT', lastError: messageOf(error).slice(0, MAX_ERROR_CHARS) },
      });
      throw error;
    }
  }

  /** Mixes the chosen takes as they are, without narrating anything. */
  async mixOnly(ownerId: number, trackId: string): Promise<AudioTrackDetailView> {
    await this.tracks.requireOwned(ownerId, trackId);
    await this.mixer.mix(ownerId, trackId);
    return this.tracks.get(ownerId, trackId);
  }

  private async record(ownerId: number, row: AudioTrack, block: TrackBlock): Promise<RecordedTake> {
    const engine = isAudioEngine(row.engine) ? row.engine : 'edge';
    const settings = parseVoiceSettings(row.voiceSettings);
    const text = narrationForEngine(block.text, engine);
    if (!plainNarration(block.text)) throw new BadRequestException('El bloque está vacío: escribe algo que narrar.');
    const take =
      engine === 'elevenlabs'
        ? await this.recordElevenLabs(ownerId, row, block, text, settings)
        : await this.recordEdge(ownerId, row, block, text, settings);
    await this.prisma.$transaction([
      this.prisma.audioTake.updateMany({ where: { trackId: row.id, blockId: block.id }, data: { chosen: false } }),
      this.prisma.audioTake.create({
        data: {
          trackId: row.id,
          blockId: block.id,
          text: block.text,
          engine,
          voiceId: take.voiceId,
          settings: settings as unknown as Prisma.InputJsonValue,
          assetId: take.assetId,
          durationMs: take.durationMs,
          alignment: take.words as unknown as Prisma.InputJsonValue,
          chosen: true,
        },
      }),
    ]);
    return take;
  }

  private async recordEdge(
    ownerId: number,
    row: AudioTrack,
    block: TrackBlock,
    text: string,
    settings: ReturnType<typeof parseVoiceSettings>,
  ): Promise<RecordedTake> {
    // Library voices (`lib:<id>`) keep their own pitch, speed and timbre on top of the take's.
    const voiceId = isNarrationVoiceRef(row.voiceId)
      ? (row.voiceId as string)
      : narrationVoiceOrDefault(row.voiceId, DEFAULT_EDGE_VOICE);
    const scratch = await AudioScratch.open();
    try {
      const subtitlesPath = scratch.path('take.vtt');
      const result = await this.voiceEngine.synthesize({
        text,
        outputPath: scratch.path('take.mp3'),
        voiceId,
        ownerId,
        ...edgeProsody(settings.speed, settings.pitchHz),
        subtitlesPath,
      });
      const asset = await this.assets.store(
        ownerId,
        await scratch.read(result.audioPath),
        audioAssetName('toma', plainNarration(block.text)),
        { origin: 'voice', prompt: plainNarration(block.text) },
      );
      const subtitles = await scratch.readText(subtitlesPath);
      const durationMs = Math.round(result.durationSeconds * 1000);
      const timed = subtitles ? wordsFromSubtitles(subtitles) : [];
      return {
        assetId: asset.id,
        durationMs,
        // Cloned voices write no subtitles: estimate so the mix still has captions.
        words:
          timed.length > 0
            ? timed
            : wordsSpreadOver(plainNarration(block.text), durationMs),
        voiceId: result.voiceId,
      };
    } finally {
      await scratch.dispose();
    }
  }

  private async recordElevenLabs(
    ownerId: number,
    row: AudioTrack,
    block: TrackBlock,
    text: string,
    settings: ReturnType<typeof parseVoiceSettings>,
  ): Promise<RecordedTake> {
    if (!row.voiceId) throw new BadRequestException('Elige una voz de ElevenLabs en la Base de la pista.');
    const { asset, speech } = await this.audio.narrateTimed(ownerId, row.voiceId, text, settings, plainNarration(block.text));
    const scratch = await AudioScratch.open();
    try {
      const path = await scratch.write('take.mp3', (await this.assets.content(ownerId, asset.id)).bytes);
      return {
        assetId: asset.id,
        durationMs: await scratch.durationMs(path),
        words: wordsFromCharacters(speech.characters, speech.startSeconds, speech.endSeconds),
        voiceId: row.voiceId,
      };
    } finally {
      await scratch.dispose();
    }
  }
}

const engineLabel = (engine: string): string => (engine === 'elevenlabs' ? 'ElevenLabs' : 'edge-tts (gratis)');
