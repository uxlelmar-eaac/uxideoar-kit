import {
  BadGatewayException,
  BadRequestException,
  Injectable,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import type { VoiceProfile } from '@prisma/client';
import { randomUUID } from 'node:crypto';
import {
  copyFile,
  mkdir,
  mkdtemp,
  readFile,
  rename,
  rm,
  writeFile,
} from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { PrismaService } from '../../../common/infrastructure/database/prisma.service';
import { SidecarJobError } from '../../../common/infrastructure/sidecar/sidecar-job.client';
import { AssetService } from '../../assets/application/asset.service';
import { ASSET_KIND } from '../../assets/domain/asset';
import {
  assertAdjustments,
  assertCloneSampleSeconds,
  assertPreviewText,
  assertProfileName,
  isCatalogVoice,
  libraryVoiceId,
  libraryVoiceRef,
  VoiceProfileRuleError,
  type VoiceAdjustments,
} from '../domain/voice-profile';
import {
  CLONE_ENGINE_UNAVAILABLE,
  LibraryVoiceEngine,
  type VoiceSource,
} from '../infrastructure/library-voice.engine';
import {
  LocalCloneClient,
  type CloneEngineStatus,
} from '../infrastructure/local-clone.client';
import {
  hasRubberband,
  normalizeReference,
  voiceLibraryDir,
} from '../infrastructure/voice-audio';

export interface VoiceProfileView extends VoiceAdjustments {
  readonly id: string;
  /** What any voice selector stores: `lib:<id>`. */
  readonly ref: string;
  readonly name: string;
  readonly engine: string;
  readonly baseVoiceId: string | null;
  readonly referenceSeconds: number | null;
  readonly consentAt: string | null;
  readonly createdAt: string;
  readonly updatedAt: string;
}

export interface VoiceEngineView {
  readonly clone: CloneEngineStatus;
  /** Formant-preserving pitch (Rubber Band) in this FFmpeg; without it timbre follows pitch. */
  readonly rubberband: boolean;
}

type AdjustmentInput = Partial<Record<keyof VoiceAdjustments, unknown>>;

const DEFAULT_CATALOG_VOICE = 'es-MX-JorgeNeural';

const view = (row: VoiceProfile): VoiceProfileView => ({
  id: row.id,
  ref: libraryVoiceRef(row.id),
  name: row.name,
  engine: row.engine,
  baseVoiceId: row.baseVoiceId,
  referenceSeconds: row.referenceSeconds,
  pitchSemitones: row.pitchSemitones,
  speed: row.speed,
  timbreSemitones: row.timbreSemitones,
  consentAt: row.consentAt?.toISOString() ?? null,
  createdAt: row.createdAt.toISOString(),
  updatedAt: row.updatedAt.toISOString(),
});

/** The user's voice library: presets of catalog voices and locally cloned voices. */
@Injectable()
export class VoiceLibraryService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly assets: AssetService,
    private readonly engine: LibraryVoiceEngine,
    private readonly clone: LocalCloneClient,
  ) {}

  async list(ownerId: number): Promise<VoiceProfileView[]> {
    const rows = await this.prisma.voiceProfile.findMany({
      where: { ownerId },
      orderBy: { updatedAt: 'desc' },
    });
    return rows.map(view);
  }

  async engineStatus(): Promise<VoiceEngineView> {
    return {
      clone: await this.clone.status(true),
      rubberband: await hasRubberband(),
    };
  }

  /** A preset of a catalog voice, or a copy (with new settings) of a library voice. */
  async createPreset(
    ownerId: number,
    input: { name: unknown; fromVoiceId: string } & AdjustmentInput,
  ): Promise<VoiceProfileView> {
    const name = this.rule(() => assertProfileName(input.name));
    const adjustments = this.rule(() => assertAdjustments(input));
    if (isCatalogVoice(input.fromVoiceId)) {
      const row = await this.prisma.voiceProfile.create({
        data: {
          ownerId,
          name,
          engine: 'edge',
          baseVoiceId: input.fromVoiceId,
          ...adjustments,
        },
      });
      return view(row);
    }
    const source = await this.require(
      ownerId,
      libraryVoiceId(input.fromVoiceId),
    );
    const id = randomUUID();
    let referencePath: string | null = null;
    if (source.referencePath) {
      referencePath = join(id, 'reference.wav');
      await mkdir(join(voiceLibraryDir(), id), { recursive: true });
      await copyFile(
        join(voiceLibraryDir(), source.referencePath),
        join(voiceLibraryDir(), referencePath),
      );
    }
    const row = await this.prisma.voiceProfile.create({
      data: {
        id,
        ownerId,
        name,
        engine: source.engine,
        baseVoiceId: source.baseVoiceId,
        referencePath,
        referenceSeconds: source.referenceSeconds,
        sampleAssetId: source.sampleAssetId,
        consentAt: source.consentAt,
        ...adjustments,
      },
    });
    return view(row);
  }

  /** Clones a voice from an audio of the library. The caller has checked the speaker's consent. */
  async createClone(
    ownerId: number,
    input: { name: unknown; assetId: number } & AdjustmentInput,
  ): Promise<VoiceProfileView> {
    const name = this.rule(() => assertProfileName(input.name));
    const adjustments = this.rule(() => assertAdjustments(input));
    const { bytes, record } = await this.assets.content(ownerId, input.assetId);
    if (record.kind !== ASSET_KIND.AUDIO) {
      throw new BadRequestException({
        code: 'voice_sample',
        message: 'La muestra tiene que ser un audio.',
      });
    }
    const id = randomUUID();
    const scratch = await mkdtemp(join(tmpdir(), 'uxideoar-voice-'));
    try {
      const raw = join(scratch, 'sample');
      const clean = join(scratch, 'reference.wav');
      await writeFile(raw, bytes);
      const seconds = await normalizeReference(raw, clean).catch(() => {
        throw new BadRequestException({
          code: 'voice_sample',
          message: 'No se pudo leer el audio de la muestra.',
        });
      });
      this.rule(() => assertCloneSampleSeconds(seconds));
      await mkdir(join(voiceLibraryDir(), id), { recursive: true });
      await rename(clean, join(voiceLibraryDir(), id, 'reference.wav')).catch(
        () => copyFile(clean, join(voiceLibraryDir(), id, 'reference.wav')),
      );
      const row = await this.prisma.voiceProfile.create({
        data: {
          id,
          ownerId,
          name,
          engine: 'clone',
          referencePath: join(id, 'reference.wav'),
          referenceSeconds: Math.round(seconds * 10) / 10,
          sampleAssetId: record.id,
          consentAt: new Date(),
          ...adjustments,
        },
      });
      return view(row);
    } finally {
      await rm(scratch, { recursive: true, force: true });
    }
  }

  async update(
    ownerId: number,
    id: string,
    input: { name?: unknown } & AdjustmentInput,
  ): Promise<VoiceProfileView> {
    const current = await this.require(ownerId, id);
    const name =
      input.name === undefined
        ? current.name
        : this.rule(() => assertProfileName(input.name));
    const adjustments = this.rule(() => assertAdjustments(input, current));
    const row = await this.prisma.voiceProfile.update({
      where: { id: current.id },
      data: { name, ...adjustments },
    });
    return view(row);
  }

  /** Deletes the voice and its files; kits, videos and tracks that used it go back to the default voice. */
  async remove(ownerId: number, id: string): Promise<void> {
    const current = await this.require(ownerId, id);
    const ref = libraryVoiceRef(current.id);
    await this.prisma.$transaction([
      this.prisma.brandKit.updateMany({
        where: { ownerId, defaultVoiceId: ref },
        data: { defaultVoiceId: null },
      }),
      this.prisma.video.updateMany({
        where: { ownerId, voiceId: ref },
        data: { voiceId: null },
      }),
      this.prisma.audioTrack.updateMany({
        where: { ownerId, voiceId: ref },
        data: { voiceId: null },
      }),
      this.prisma.presenter.updateMany({
        where: { ownerId, voiceId: ref },
        data: { voiceId: DEFAULT_CATALOG_VOICE, voiceProvider: 'edge' },
      }),
      this.prisma.voiceProfile.delete({ where: { id: current.id } }),
    ]);
    await rm(join(voiceLibraryDir(), current.id), {
      recursive: true,
      force: true,
    });
  }

  /** A test phrase read with a voice and sliders that need not be saved yet; MP3 bytes. */
  async preview(
    ownerId: number,
    input: { voiceId: string; text?: unknown } & AdjustmentInput,
  ): Promise<Buffer> {
    const text = this.rule(() => assertPreviewText(input.text));
    let source: VoiceSource;
    let base: VoiceAdjustments | undefined;
    if (isCatalogVoice(input.voiceId)) {
      source = {
        id: 'preview',
        engine: 'edge',
        baseVoiceId: input.voiceId,
        referencePath: null,
      };
    } else {
      const profile = await this.require(
        ownerId,
        libraryVoiceId(input.voiceId),
      );
      source = profile;
      base = profile;
    }
    const adjustments = this.rule(() => assertAdjustments(input, base));
    const folder = await mkdtemp(join(tmpdir(), 'uxideoar-preview-'));
    try {
      const outputPath = join(folder, 'preview.mp3');
      await this.engine.speak(source, adjustments, {
        text,
        outputPath,
        ownerId,
      });
      return await readFile(outputPath);
    } catch (error) {
      if (
        error instanceof Error &&
        error.message === CLONE_ENGINE_UNAVAILABLE
      ) {
        throw new ServiceUnavailableException({
          code: 'VOICE_CLONE_ENGINE_OFF',
          message: CLONE_ENGINE_UNAVAILABLE,
        });
      }
      if (error instanceof SidecarJobError)
        throw new BadGatewayException(
          `El motor de clonado falló: ${error.message}`,
        );
      throw error;
    } finally {
      await rm(folder, { recursive: true, force: true });
    }
  }

  private async require(
    ownerId: number,
    id: string | null,
  ): Promise<VoiceProfile> {
    const row = id
      ? await this.prisma.voiceProfile.findFirst({ where: { id, ownerId } })
      : null;
    if (!row) throw new NotFoundException('Esa voz no está en tu biblioteca.');
    return row;
  }

  private rule<T>(check: () => T): T {
    try {
      return check();
    } catch (error) {
      if (error instanceof VoiceProfileRuleError) {
        throw new BadRequestException({
          code: error.code,
          message: error.message,
        });
      }
      throw error;
    }
  }
}
