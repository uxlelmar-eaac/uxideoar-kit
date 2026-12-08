import { Injectable, Logger } from '@nestjs/common';
import { createHash, randomUUID } from 'node:crypto';
import { access, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { PrismaService } from '../../../common/infrastructure/database/prisma.service';
import {
  EdgeTtsVoiceEngine,
  probeAudioDuration,
  type VoiceEngine,
  type VoiceRequest,
  type VoiceResult,
} from '../../render/infrastructure/edge-tts.voice-engine';
import {
  libraryVoiceId,
  libraryVoiceRef,
  rescaleSubtitleTimes,
  type VoiceAdjustments,
} from '../domain/voice-profile';
import { LocalCloneClient } from './local-clone.client';
import { adjustVoice, voiceLibraryDir } from './voice-audio';

/** What a library voice reads with, before its adjustments. */
export interface VoiceSource {
  readonly id: string;
  readonly engine: string;
  readonly baseVoiceId: string | null;
  /** Relative to the voice library folder. */
  readonly referencePath: string | null;
}

interface ProfileRow extends VoiceSource, VoiceAdjustments {
  readonly updatedAt: Date;
}

export const CLONE_ENGINE_UNAVAILABLE =
  'El motor local de clonado no está encendido. Enciéndelo (guía en Raíz → Preparación) o usa una voz del catálogo.';

const exists = (path: string) =>
  access(path).then(
    () => true,
    () => false,
  );

/**
 * The voice engine every narration goes through. Catalog voices go straight
 * to edge-tts; `lib:<id>` voices read with their base (a catalog voice or the
 * local cloning sidecar) and then get their pitch, speed and timbre.
 */
@Injectable()
export class LibraryVoiceEngine implements VoiceEngine {
  private readonly logger = new Logger(LibraryVoiceEngine.name);

  constructor(
    private readonly edge: EdgeTtsVoiceEngine,
    private readonly prisma: PrismaService,
    private readonly clone: LocalCloneClient,
  ) {}

  async synthesize(request: VoiceRequest): Promise<VoiceResult> {
    const id = libraryVoiceId(request.voiceId);
    if (!id) return this.edge.synthesize(request);
    const profile = await this.find(id, request.ownerId);
    if (!profile) {
      this.logger.warn(
        `Library voice ${id} not found for its owner; using the default voice.`,
      );
      return this.edge.synthesize({ ...request, voiceId: null });
    }
    return this.speak(profile, profile, request);
  }

  /** Cache tag of a voice: a library voice changes whenever its settings do. */
  async voiceTag(
    voiceId: string | null | undefined,
    ownerId?: number | null,
  ): Promise<string> {
    const id = libraryVoiceId(voiceId);
    if (!id) return voiceId ?? 'default';
    const profile = await this.find(id, ownerId);
    return profile ? `${voiceId}@${profile.updatedAt.getTime()}` : 'default';
  }

  /** Reads with a source and adjustments; previews pass sliders not saved yet. */
  async speak(
    source: VoiceSource,
    adjustments: VoiceAdjustments,
    request: VoiceRequest,
  ): Promise<VoiceResult> {
    await mkdir(dirname(request.outputPath), { recursive: true });
    const temporary = join(
      dirname(request.outputPath),
      `.base-${randomUUID()}.mp3`,
    );
    try {
      let basePath: string;
      if (source.engine === 'clone') {
        basePath = await this.clonedTake(source, request.text, request.signal);
      } else {
        await this.edge.synthesize({
          ...request,
          voiceId: source.baseVoiceId,
          outputPath: temporary,
        });
        basePath = temporary;
        if (request.subtitlesPath && adjustments.speed !== 1)
          await this.rescale(request.subtitlesPath, adjustments.speed);
      }
      await adjustVoice(basePath, request.outputPath, adjustments);
    } finally {
      await rm(temporary, { force: true });
    }
    return {
      audioPath: request.outputPath,
      durationSeconds: await probeAudioDuration(request.outputPath),
      voiceId: libraryVoiceRef(source.id),
    };
  }

  /** The cloned reading of a text, kept per voice so new sliders never read it again. */
  private async clonedTake(
    source: VoiceSource,
    text: string,
    signal?: AbortSignal,
  ): Promise<string> {
    if (!source.referencePath)
      throw new Error('The cloned voice has no reference sample.');
    const folder = join(voiceLibraryDir(), source.id, 'cache');
    const cached = join(
      folder,
      `${createHash('sha256').update(text).digest('hex')}.wav`,
    );
    if (await exists(cached)) return cached;
    if ((await this.clone.status()).state !== 'up')
      throw new Error(CLONE_ENGINE_UNAVAILABLE);
    const reference = await readFile(
      join(voiceLibraryDir(), source.referencePath),
    );
    const bytes = await this.clone.synthesize(reference, text, signal);
    await mkdir(folder, { recursive: true });
    await writeFile(cached, bytes);
    return cached;
  }

  private async rescale(path: string, speed: number): Promise<void> {
    const subtitles = await readFile(path, 'utf8').catch(() => null);
    if (subtitles)
      await writeFile(path, rescaleSubtitleTimes(subtitles, speed), 'utf8');
  }

  private find(
    id: string,
    ownerId?: number | null,
  ): Promise<ProfileRow | null> {
    return this.prisma.voiceProfile.findFirst({
      where: { id, ...(typeof ownerId === 'number' ? { ownerId } : {}) },
      select: {
        id: true,
        engine: true,
        baseVoiceId: true,
        referencePath: true,
        pitchSemitones: true,
        speed: true,
        timbreSemitones: true,
        updatedAt: true,
      },
    });
  }
}
