import { BadGatewayException, BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../../common/infrastructure/database/prisma.service';
import { AudioGenerationService } from '../../ai/application/audio-generation.service';
import { ScriptDraftService } from '../../render/application/script-draft.service';
import {
  buildMusicPlanPrompt,
  buildSfxPrompt,
  parseMusicPlan as parseModelMusicPlan,
  parseSfxSuggestions,
  type TimedBlock,
} from '../domain/audio-prompts';
import {
  MAX_SFX_CUES,
  MUSIC_SECTION_MAX_MS,
  MUSIC_SECTION_MIN_MS,
  assertSfxSeconds,
  parseMix,
  parseMusicPlan,
  parseTrackBlocks,
  parseVoiceSettings,
} from '../domain/audio-track';
import { timelineLengthMs } from '../domain/captions';
import { timelineOf, type AudioTrackDetailView } from './audio-track.view';
import { AudioTracksService, ruleError } from './audio-tracks.service';

export interface CueInput {
  blockId?: string | null;
  prompt?: string;
  offsetMs?: number;
  durationMs?: number | null;
  gain?: number;
}

/** Music and sound effects proposed from the script and generated with the user's ElevenLabs key. */
@Injectable()
export class AudioSoundService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly tracks: AudioTracksService,
    private readonly engine: ScriptDraftService,
    private readonly audio: AudioGenerationService,
  ) {}

  /** The model reads the blocks and their timing and proposes a style per section. */
  async proposeMusic(ownerId: number, trackId: string): Promise<AudioTrackDetailView> {
    const { row, timed } = await this.timed(ownerId, trackId);
    const tone = row.scriptId
      ? ((await this.prisma.script.findFirst({ where: { id: row.scriptId }, select: { tone: true } }))?.tone ??
        'didactico')
      : 'didactico';
    const { text } = await this.engine.complete(buildMusicPlanPrompt({ title: row.title, tone, blocks: timed }), {
      id: ownerId,
    });
    const plan = parseModelMusicPlan(text, timed);
    if (!plan) throw new BadGatewayException('El motor no devolvió un plan de música legible.');
    await this.prisma.audioTrack.update({
      where: { id: trackId },
      data: { musicPlan: plan as unknown as Prisma.InputJsonValue },
    });
    return this.tracks.get(ownerId, trackId);
  }

  /** Composes the plan's sections (or one section as long as the track) and uses the result as music. */
  async composeMusic(ownerId: number, trackId: string): Promise<AudioTrackDetailView> {
    const { row, lengthMs } = await this.timed(ownerId, trackId);
    const plan = parseMusicPlan(row.musicPlan);
    const sections =
      plan.sections.length > 0
        ? plan.sections
        : [
            {
              label: 'Fondo',
              style: '',
              durationMs: Math.min(MUSIC_SECTION_MAX_MS, Math.max(MUSIC_SECTION_MIN_MS, lengthMs)),
            },
          ];
    if (!plan.prompt && sections.every((section) => !section.style)) {
      throw new BadRequestException('Describe el estilo de la música o pide una propuesta desde el guion.');
    }
    const asset = await this.audio.composePlannedMusic(ownerId, plan.prompt, plan.instrumental, sections);
    await this.prisma.audioTrack.update({ where: { id: trackId }, data: { musicAssetId: asset.id, status: 'DRAFT' } });
    return this.tracks.get(ownerId, trackId);
  }

  /** Suggested effects arrive without audio: the user keeps, edits or generates each one. */
  async suggestEffects(ownerId: number, trackId: string): Promise<AudioTrackDetailView> {
    const { row, timed } = await this.timed(ownerId, trackId);
    const { text } = await this.engine.complete(buildSfxPrompt({ title: row.title, blocks: timed }), { id: ownerId });
    const existing = await this.prisma.audioCue.count({ where: { trackId } });
    const suggestions = parseSfxSuggestions(text, timed).slice(0, Math.max(0, MAX_SFX_CUES - existing));
    if (suggestions.length > 0) {
      await this.prisma.audioCue.createMany({
        data: suggestions.map((cue) => ({ ...cue, trackId, kind: 'sfx' })),
      });
    }
    return this.tracks.get(ownerId, trackId);
  }

  async addCue(ownerId: number, trackId: string, input: CueInput): Promise<AudioTrackDetailView> {
    await this.tracks.requireOwned(ownerId, trackId);
    if ((await this.prisma.audioCue.count({ where: { trackId } })) >= MAX_SFX_CUES) {
      throw new BadRequestException(`Una pista lleva como mucho ${MAX_SFX_CUES} efectos.`);
    }
    const prompt = input.prompt?.trim() ?? '';
    if (prompt.length < 3) throw new BadRequestException('Describe el efecto.');
    await this.prisma.audioCue.create({
      data: {
        trackId,
        kind: 'sfx',
        blockId: input.blockId ?? null,
        prompt: prompt.slice(0, 300),
        offsetMs: Math.max(0, Math.round(input.offsetMs ?? 0)),
        durationMs: this.durationMs(input.durationMs),
        gain: input.gain ?? 1,
      },
    });
    return this.tracks.get(ownerId, trackId);
  }

  /** A new description or length drops the old audio: it no longer matches. */
  async updateCue(ownerId: number, trackId: string, cueId: string, input: CueInput): Promise<AudioTrackDetailView> {
    const cue = await this.requireCue(ownerId, trackId, cueId);
    const data: Prisma.AudioCueUncheckedUpdateInput = {};
    if (input.blockId !== undefined) data.blockId = input.blockId;
    if (input.offsetMs !== undefined) data.offsetMs = Math.max(0, Math.round(input.offsetMs));
    if (input.gain !== undefined) data.gain = input.gain;
    if (input.prompt !== undefined && input.prompt.trim() !== cue.prompt) {
      if (input.prompt.trim().length < 3) throw new BadRequestException('Describe el efecto.');
      data.prompt = input.prompt.trim().slice(0, 300);
      data.assetId = null;
    }
    if (input.durationMs !== undefined && input.durationMs !== cue.durationMs) {
      data.durationMs = this.durationMs(input.durationMs);
      data.assetId = null;
    }
    await this.prisma.$transaction([
      this.prisma.audioCue.update({ where: { id: cueId }, data }),
      this.prisma.audioTrack.update({ where: { id: trackId }, data: { status: 'DRAFT' } }),
    ]);
    return this.tracks.get(ownerId, trackId);
  }

  async deleteCue(ownerId: number, trackId: string, cueId: string): Promise<AudioTrackDetailView> {
    await this.requireCue(ownerId, trackId, cueId);
    await this.prisma.$transaction([
      this.prisma.audioCue.delete({ where: { id: cueId } }),
      this.prisma.audioTrack.update({ where: { id: trackId }, data: { status: 'DRAFT' } }),
    ]);
    return this.tracks.get(ownerId, trackId);
  }

  async generateCue(ownerId: number, trackId: string, cueId: string): Promise<AudioTrackDetailView> {
    const cue = await this.requireCue(ownerId, trackId, cueId);
    const seconds = cue.durationMs === null ? null : cue.durationMs / 1000;
    const asset = await this.audio.soundEffect(ownerId, cue.prompt, seconds);
    await this.prisma.$transaction([
      this.prisma.audioCue.update({ where: { id: cueId }, data: { assetId: asset.id } }),
      this.prisma.audioTrack.update({ where: { id: trackId }, data: { status: 'DRAFT' } }),
    ]);
    return this.tracks.get(ownerId, trackId);
  }

  private durationMs(value: number | null | undefined): number | null {
    try {
      const seconds = assertSfxSeconds(value === null || value === undefined ? null : value / 1000);
      return seconds === null ? null : Math.round(seconds * 1000);
    } catch (error) {
      return ruleError(error);
    }
  }

  private async requireCue(ownerId: number, trackId: string, cueId: string) {
    await this.tracks.requireOwned(ownerId, trackId);
    const cue = await this.prisma.audioCue.findFirst({ where: { id: cueId, trackId } });
    if (!cue) throw new NotFoundException('Effect not found.');
    return cue;
  }

  private async timed(ownerId: number, trackId: string) {
    const row = await this.tracks.requireOwned(ownerId, trackId);
    const blocks = parseTrackBlocks(row.blocks);
    if (blocks.length === 0) throw new BadRequestException('La pista no tiene bloques todavía.');
    const takes = await this.prisma.audioTake.findMany({ where: { trackId, chosen: true } });
    const timeline = timelineOf(blocks, takes, parseMix(row.mix), parseVoiceSettings(row.voiceSettings));
    const timed: TimedBlock[] = blocks.map((block, index) => ({ block, durationMs: timeline[index].durationMs }));
    return { row, timed, lengthMs: timelineLengthMs(timeline) };
  }
}
