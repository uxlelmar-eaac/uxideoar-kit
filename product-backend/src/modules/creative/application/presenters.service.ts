import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { Presenter } from '@prisma/client';
import { PrismaService } from '../../../common/infrastructure/database/prisma.service';
import { sidecarEndpointFromEnv } from '../../../common/infrastructure/sidecar/sidecar-job.client';
import { isOwnVoiceRef } from '../../voices/application/voice-ref.guard';

export const PRESENTER_VOICE_PROVIDERS = ['edge', 'elevenlabs'] as const;
export type PresenterVoiceProvider = (typeof PRESENTER_VOICE_PROVIDERS)[number];

export interface PresenterInput {
  readonly name?: string;
  readonly voiceProvider?: string;
  readonly voiceId?: string;
  readonly portraitAssetId?: number | null;
  /** Required for a voice from ElevenLabs (a cloned or designed voice). */
  readonly consentConfirmed?: boolean;
}

export interface PresenterView {
  readonly id: string;
  readonly name: string;
  readonly voiceProvider: PresenterVoiceProvider;
  readonly voiceId: string;
  readonly portraitAssetId: number | null;
  readonly consentAt: string | null;
  readonly updatedAt: string;
}

export interface PresenterCapabilities {
  /** The GPU worker is configured: a portrait becomes a talking head. */
  readonly gpuAvatar: boolean;
}

const view = (row: Presenter): PresenterView => ({
  id: row.id,
  name: row.name,
  voiceProvider: row.voiceProvider === 'elevenlabs' ? 'elevenlabs' : 'edge',
  voiceId: row.voiceId,
  portraitAssetId: row.portraitAssetId,
  consentAt: row.consentAt?.toISOString() ?? null,
  updatedAt: row.updatedAt.toISOString(),
});

/** Digital presenters: one voice (with consent when cloned) and an optional portrait. */
@Injectable()
export class PresentersService {
  constructor(private readonly prisma: PrismaService) {}

  capabilities(): PresenterCapabilities {
    return {
      gpuAvatar:
        sidecarEndpointFromEnv('GPU_WORKER_URL', 'GPU_WORKER_TOKEN') !== null,
    };
  }

  async list(userId: number): Promise<PresenterView[]> {
    const rows = await this.prisma.presenter.findMany({
      where: { ownerId: userId },
      orderBy: { updatedAt: 'desc' },
    });
    return rows.map(view);
  }

  async create(userId: number, input: PresenterInput): Promise<PresenterView> {
    const name = (input.name ?? '').trim();
    if (!name) throw new BadRequestException('Ponle nombre al presentador.');
    const voice = await this.voice(userId, input);
    const portraitAssetId = await this.portrait(
      userId,
      input.portraitAssetId ?? null,
    );
    const row = await this.prisma.presenter.create({
      data: {
        ownerId: userId,
        name: name.slice(0, 80),
        ...voice,
        portraitAssetId,
      },
    });
    return view(row);
  }

  async update(
    userId: number,
    id: string,
    input: PresenterInput,
  ): Promise<PresenterView> {
    const current = await this.require(userId, id);
    const voice =
      input.voiceId !== undefined || input.voiceProvider !== undefined
        ? await this.voice(userId, {
            ...input,
            voiceProvider: input.voiceProvider ?? current.voiceProvider,
            voiceId: input.voiceId ?? current.voiceId,
          })
        : {};
    const portraitAssetId =
      input.portraitAssetId === undefined
        ? undefined
        : await this.portrait(userId, input.portraitAssetId);
    const row = await this.prisma.presenter.update({
      where: { id },
      data: {
        ...(input.name?.trim() ? { name: input.name.trim().slice(0, 80) } : {}),
        ...voice,
        ...(portraitAssetId === undefined ? {} : { portraitAssetId }),
      },
    });
    return view(row);
  }

  async remove(userId: number, id: string): Promise<void> {
    await this.require(userId, id);
    await this.prisma.presenter.delete({ where: { id } });
  }

  async require(userId: number, id: string): Promise<Presenter> {
    const row = await this.prisma.presenter.findFirst({
      where: { id, ownerId: userId },
    });
    if (!row) throw new NotFoundException('Presentador no encontrado.');
    return row;
  }

  private async voice(
    userId: number,
    input: PresenterInput,
  ): Promise<{
    voiceProvider: string;
    voiceId: string;
    consentAt: Date | null;
  }> {
    const provider = input.voiceProvider ?? 'edge';
    const voiceId = (input.voiceId ?? '').trim();
    if (provider === 'edge') {
      // Catalog voices and the user's own library voices (`lib:<id>`).
      if (!(await isOwnVoiceRef(this.prisma, userId, voiceId))) {
        throw new BadRequestException(
          'Elige una voz del catálogo o de tu biblioteca.',
        );
      }
      return { voiceProvider: 'edge', voiceId, consentAt: null };
    }
    if (provider !== 'elevenlabs' || !/^[A-Za-z0-9]{8,64}$/.test(voiceId)) {
      throw new BadRequestException('Voz desconocida.');
    }
    if (input.consentConfirmed !== true) {
      throw new BadRequestException({
        code: 'VOICE_CONSENT_REQUIRED',
        message:
          'Confirma que la voz es tuya o que la persona te dio permiso de usarla.',
      });
    }
    return { voiceProvider: 'elevenlabs', voiceId, consentAt: new Date() };
  }

  private async portrait(
    userId: number,
    assetId: number | null,
  ): Promise<number | null> {
    if (assetId === null) return null;
    const asset = await this.prisma.userAsset.findFirst({
      where: { id: assetId, userId },
    });
    if (!asset || !asset.mimeType.startsWith('image/')) {
      throw new BadRequestException(
        'El retrato debe ser una imagen de tu biblioteca.',
      );
    }
    return asset.id;
  }
}
