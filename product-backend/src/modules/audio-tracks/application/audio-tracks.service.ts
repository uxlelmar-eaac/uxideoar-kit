import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../../common/infrastructure/database/prisma.service';
import { ASSET_KIND } from '../../assets/domain/asset';
import { parseScriptBlocks } from '../../scripts/domain/script-blocks';
import { StudioProjectService } from '../../studio/application/studio-project.service';
import {
  AudioTrackRuleError,
  TITLE_MAX_CHARS,
  assertMix,
  assertMusicPlan,
  assertTrackBlocks,
  assertVoiceSettings,
  blocksFromScript,
  isAudioEngine,
  parseTrackBlocks,
  syncBlocksWithScript,
} from '../domain/audio-track';
import {
  toDetailView,
  toSummaryView,
  type AudioTrackDetailView,
  type AudioTrackSummaryView,
} from './audio-track.view';
import { failStaleGenerating } from './audio-recovery';

const LIST_LIMIT = 100;

export const TRACK_INCLUDE = {
  script: { select: { id: true, title: true, blocks: true } },
  takes: { orderBy: { createdAt: 'desc' } },
  cues: { orderBy: { createdAt: 'asc' } },
  _count: { select: { projects: true } },
} satisfies Prisma.AudioTrackInclude;

export interface AudioTrackCreate {
  title?: string;
  scriptId?: string;
  projectId?: string;
}

export interface AudioTrackUpdate {
  title?: string;
  engine?: string;
  voiceId?: string | null;
  voiceSettings?: unknown;
  mix?: unknown;
  musicPlan?: unknown;
  musicAssetId?: number | null;
  blocks?: unknown;
}

export const ruleError = (error: unknown): never => {
  if (error instanceof AudioTrackRuleError) {
    throw new BadRequestException({ code: error.code, message: error.message });
  }
  throw error;
};

const checked = <T>(check: () => T): T => {
  try {
    return check();
  } catch (error) {
    return ruleError(error);
  }
};

/** Audio tracks: ownership, edits, the script they narrate and the videos that use them. */
@Injectable()
export class AudioTracksService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly projects: StudioProjectService,
  ) {}

  async list(ownerId: number): Promise<AudioTrackSummaryView[]> {
    await failStaleGenerating(this.prisma, ownerId);
    const rows = await this.prisma.audioTrack.findMany({
      where: { ownerId },
      orderBy: { updatedAt: 'desc' },
      take: LIST_LIMIT,
      include: TRACK_INCLUDE,
    });
    return rows.map(toSummaryView);
  }

  /** A track born from a script copies its blocks; from a project it takes the project's script. */
  async create(ownerId: number, input: AudioTrackCreate): Promise<AudioTrackDetailView> {
    let title = input.title?.trim() ?? '';
    let scriptId = input.scriptId ?? null;
    if (input.projectId) {
      const { project } = await this.projects.get(ownerId, input.projectId);
      title ||= project.title;
      scriptId ??= project.scriptId;
    }
    const script = scriptId ? await this.requireScript(ownerId, scriptId) : null;
    title ||= script?.title ?? '';
    const row = await this.prisma.audioTrack.create({
      data: {
        ownerId,
        title: (title || 'Pista sin título').slice(0, TITLE_MAX_CHARS),
        scriptId: script?.id ?? null,
        blocks: script ? blocksFromScript(parseScriptBlocks(script.blocks)) : [],
      },
    });
    if (input.projectId) {
      await this.prisma.studioProject.update({ where: { id: input.projectId }, data: { audioTrackId: row.id } });
    }
    return this.get(ownerId, row.id);
  }

  async get(ownerId: number, trackId: string): Promise<AudioTrackDetailView> {
    await failStaleGenerating(this.prisma, ownerId);
    const row = await this.prisma.audioTrack.findFirst({
      where: { id: trackId, ownerId },
      include: {
        ...TRACK_INCLUDE,
        projects: { select: { id: true, title: true }, orderBy: { updatedAt: 'desc' } },
      },
    });
    if (!row) throw new NotFoundException('Audio track not found.');
    return toDetailView(row);
  }

  /** 404 for missing and foreign tracks alike, so ids cannot be probed. */
  async requireOwned(ownerId: number, trackId: string) {
    const row = await this.prisma.audioTrack.findFirst({ where: { id: trackId, ownerId } });
    if (!row) throw new NotFoundException('Audio track not found.');
    return row;
  }

  async update(ownerId: number, trackId: string, input: AudioTrackUpdate): Promise<AudioTrackDetailView> {
    await this.requireOwned(ownerId, trackId);
    const data: Prisma.AudioTrackUncheckedUpdateInput = {};
    if (input.title !== undefined) {
      const title = input.title.trim();
      if (!title) throw new BadRequestException('The title cannot be empty.');
      data.title = title.slice(0, TITLE_MAX_CHARS);
    }
    if (input.engine !== undefined) {
      if (!isAudioEngine(input.engine)) throw new BadRequestException(`Unknown engine: ${input.engine}.`);
      data.engine = input.engine;
    }
    if (input.voiceId !== undefined) data.voiceId = input.voiceId?.trim() || null;
    if (input.voiceSettings !== undefined) {
      data.voiceSettings = checked(() => assertVoiceSettings(input.voiceSettings)) as Prisma.InputJsonValue;
    }
    if (input.mix !== undefined) data.mix = checked(() => assertMix(input.mix)) as Prisma.InputJsonValue;
    if (input.musicPlan !== undefined) {
      data.musicPlan = checked(() => assertMusicPlan(input.musicPlan)) as unknown as Prisma.InputJsonValue;
    }
    if (input.musicAssetId !== undefined) {
      if (input.musicAssetId !== null) await this.requireAudioAsset(ownerId, input.musicAssetId);
      data.musicAssetId = input.musicAssetId;
    }
    if (input.blocks !== undefined) {
      data.blocks = checked(() => assertTrackBlocks(input.blocks)) as unknown as Prisma.InputJsonValue;
    }
    // Anything that changes what is heard asks for a new mix.
    if (input.mix !== undefined || input.musicAssetId !== undefined || input.blocks !== undefined) {
      data.status = 'DRAFT';
    }
    await this.prisma.audioTrack.update({ where: { id: trackId }, data });
    return this.get(ownerId, trackId);
  }

  /** Brings the script's edits in; untouched blocks keep their pause marks and takes. */
  async syncScript(ownerId: number, trackId: string): Promise<AudioTrackDetailView> {
    const row = await this.requireOwned(ownerId, trackId);
    if (!row.scriptId) throw new BadRequestException('This track is not tied to a script.');
    const script = await this.requireScript(ownerId, row.scriptId);
    const blocks = syncBlocksWithScript(parseTrackBlocks(row.blocks), parseScriptBlocks(script.blocks));
    await this.prisma.audioTrack.update({
      where: { id: trackId },
      data: { blocks: blocks as unknown as Prisma.InputJsonValue, status: 'DRAFT' },
    });
    return this.get(ownerId, trackId);
  }

  async remove(ownerId: number, trackId: string): Promise<void> {
    await this.requireOwned(ownerId, trackId);
    await this.prisma.audioTrack.delete({ where: { id: trackId } });
  }

  /** The video takes this track's voice and background at its next render. */
  async linkProject(ownerId: number, trackId: string, projectId: string): Promise<AudioTrackDetailView> {
    await this.requireOwned(ownerId, trackId);
    await this.projects.get(ownerId, projectId);
    await this.prisma.studioProject.update({ where: { id: projectId }, data: { audioTrackId: trackId } });
    return this.get(ownerId, trackId);
  }

  async requireAudioAsset(ownerId: number, assetId: number) {
    const asset = await this.prisma.userAsset.findFirst({ where: { id: assetId, userId: ownerId } });
    if (!asset || asset.kind !== ASSET_KIND.AUDIO) {
      throw new BadRequestException('Elige un audio de tu biblioteca.');
    }
    return asset;
  }

  private async requireScript(ownerId: number, scriptId: string) {
    const script = await this.prisma.script.findFirst({ where: { id: scriptId, ownerId } });
    if (!script) throw new NotFoundException('Script not found.');
    return script;
  }
}
