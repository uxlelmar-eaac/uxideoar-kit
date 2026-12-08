import {
  BadRequestException,
  ConflictException,
  Injectable,
} from '@nestjs/common';
import { PrismaService } from '../../../common/infrastructure/database/prisma.service';
import {
  AssetService,
  type AssetView,
} from '../../assets/application/asset.service';
import {
  generateWithFallback,
  NoAvatarRouteError,
} from '../domain/avatar-image-route';
import { backdropFor, candidatePrompt } from '../domain/avatar-prompt';
import {
  normalizeAvatarDescription,
  parseAvatarKind,
  parseStylePreset,
} from '../domain/avatar.rules';
import { readAvatarFile } from '../infrastructure/avatar-storage';
import {
  MatteClient,
  MatteUnavailableError,
} from '../infrastructure/matte.client';
import { AvatarRoutes } from './avatar-routes';
import { findShot } from './avatar-shot.helpers';
import { AvatarsService } from './avatars.service';

export interface PortraitRequest {
  readonly description?: unknown;
  readonly kind?: unknown;
  readonly stylePreset?: unknown;
}

export interface GeneratedPortrait {
  readonly asset: AssetView;
  readonly routeId: string;
  readonly costUsd: number;
  /** False when the cut-out engine was off and the portrait kept its backdrop. */
  readonly transparent: boolean;
}

const fileSafe = (text: string): string =>
  text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^\w-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40) || 'retrato';

/**
 * Presenter portraits from the avatar pipeline (PLAN-AVATARS phase 6): a new
 * portrait on the cheapest route with the same transparency chain, or a copy
 * of an approved avatar shot. Both land in the user's library as an image, so
 * the presenter and the avatar stay separate (no link between them).
 */
@Injectable()
export class PresenterPortraitService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly avatars: AvatarsService,
    private readonly routes: AvatarRoutes,
    private readonly matte: MatteClient,
    private readonly assets: AssetService,
  ) {}

  /** AV-6.2: copy of one approved shot as a library image. */
  async fromShot(
    userId: number,
    avatarId: string,
    shotId: string,
  ): Promise<AssetView> {
    const avatar = await this.avatars.require(userId, avatarId);
    const shot = await findShot(this.prisma, avatar.id, shotId);
    if (shot.status !== 'approved' || !shot.path)
      throw new ConflictException({
        code: 'SHOT_NOT_APPROVED',
        message: 'Solo se puede copiar una toma aprobada.',
      });
    const bytes = await readAvatarFile(avatar.id, shot.path);
    return this.assets.store(
      userId,
      bytes,
      `${fileSafe(avatar.name)}-${shot.slot}.png`,
      // The library titles assets from their prompt: keep it readable.
      {
        origin: 'ai_image',
        prompt: `Retrato de ${avatar.name} (${shot.slot})`,
      },
    );
  }

  /** AV-6.1: a front bust from a description, cut out like avatar shots. */
  async generate(
    userId: number,
    request: PortraitRequest,
  ): Promise<GeneratedPortrait> {
    const description = this.description(request.description);
    const look = {
      kind: parseAvatarKind(request.kind ?? 'realistic'),
      framing: 'bust',
      description,
      stylePreset: parseStylePreset(request.stylePreset),
      stylePrompt: null,
    };
    const routes = await this.routes.forUser(userId);
    if (routes.length === 0)
      throw new ConflictException({
        code: 'NO_IMAGE_ROUTE',
        message:
          'Conecta una llave de imágenes (Gemini, Grok u OpenAI) en Conexiones de IA o un servidor GPU.',
      });
    const prompt = candidatePrompt(look, 'frontal');
    let result;
    try {
      result = await generateWithFallback(routes, {
        prompt,
        references: [],
        seed: null,
      });
    } catch (error) {
      if (error instanceof NoAvatarRouteError)
        throw new BadRequestException({
          code: 'PORTRAIT_FAILED',
          message: error.message,
        });
      throw error;
    }
    const cut = await this.matte
      .matte(result.bytes, 'bust', backdropFor(description))
      .catch((error: unknown) => {
        if (error instanceof MatteUnavailableError) return null;
        throw error;
      });
    const asset = await this.assets.store(
      userId,
      cut?.png ?? result.bytes,
      `presentador-${fileSafe(description)}.png`,
      { origin: 'ai_image', prompt: `Retrato: ${description}` },
    );
    return {
      asset,
      routeId: result.routeId,
      costUsd: result.costUsd,
      transparent: cut !== null,
    };
  }

  private description(raw: unknown): string {
    try {
      return normalizeAvatarDescription(raw);
    } catch (error) {
      throw new BadRequestException(
        error instanceof Error ? error.message : 'Describe al presentador.',
      );
    }
  }
}
