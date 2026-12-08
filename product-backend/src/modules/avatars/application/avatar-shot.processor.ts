import { Injectable, Logger } from '@nestjs/common';
import { Prisma, type Avatar, type AvatarShot } from '@prisma/client';
import { PrismaService } from '../../../common/infrastructure/database/prisma.service';
import {
  NoAvatarRouteError,
  generateWithFallback,
  type AvatarImageRoute,
} from '../domain/avatar-image-route';
import {
  betterShot,
  likenessRetries,
  likenessThreshold,
  reviewWarning,
  shotPasses,
} from '../domain/avatar-likeness';
import { backdropFor } from '../domain/avatar-prompt';
import {
  readAvatarFile,
  removeAvatarFile,
  safeShotFileName,
  writeAvatarFile,
} from '../infrastructure/avatar-storage';
import { MatteClient } from '../infrastructure/matte.client';
import { AvatarRoutes } from './avatar-routes';
import { refreshAvatarStatus } from './avatar-status';

/** Uploaded photo candidates carry `source:<file>` as prompt and `upload` as provider. */
export const UPLOAD_PROVIDER = 'upload';
export const SOURCE_PROMPT_PREFIX = 'source:';
const MAX_PHOTO_REFERENCES = 4;

interface Attempt {
  readonly png: Buffer;
  readonly valid: boolean;
  readonly reasons: readonly string[];
  readonly similarity: number | null;
  readonly routeId: string;
  readonly seed: number | null;
  readonly model: string;
}

type ShotWithAvatar = AvatarShot & { avatar: Avatar };

const sourceFiles = (raw: unknown): string[] =>
  Array.isArray(raw)
    ? raw.filter((item): item is string => typeof item === 'string')
    : [];

/**
 * Turns one claimed shot into a reviewed PNG: image route with fallback,
 * matte with cleanup and framing, transparency validator and likeness with
 * the anchor, retrying the worst cases (AV-1.4, AV-1.7 to AV-1.9).
 */
@Injectable()
export class AvatarShotProcessor {
  private readonly logger = new Logger(AvatarShotProcessor.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly routes: AvatarRoutes,
    private readonly matte: MatteClient,
  ) {}

  async process(shotId: string): Promise<void> {
    const shot = await this.prisma.avatarShot.findUnique({
      where: { id: shotId },
      include: { avatar: true },
    });
    if (!shot || shot.status !== 'generating') return;
    let spent = 0;
    try {
      // Without the cutout every image is thrown away: check before paying.
      await this.matte.assertReady();
      const outcome =
        shot.provider === UPLOAD_PROVIDER
          ? await this.fromPhoto(shot)
          : await this.fromRoutes(shot, cost => (spent += cost));
      await this.store(shot, outcome, spent);
    } catch (error) {
      const reason = error instanceof Error ? error.message : String(error);
      this.logger.warn(`Avatar shot ${shot.id} failed: ${reason}`);
      await this.prisma.avatarShot.updateMany({
        where: { id: shot.id, status: 'generating' },
        data: {
          status: 'failed',
          failureReason: reason.slice(0, 500),
          costUsd: this.total(shot, spent),
        },
      });
    } finally {
      await refreshAvatarStatus(this.prisma, shot.avatarId);
    }
  }

  private async fromPhoto(shot: ShotWithAvatar): Promise<Attempt> {
    const file = shot.prompt.slice(SOURCE_PROMPT_PREFIX.length);
    const matted = await this.matte.matte(
      await readAvatarFile(shot.avatarId, file),
      shot.avatar.framing,
      null,
    );
    return {
      png: matted.png,
      valid: matted.valid,
      reasons: matted.reasons,
      similarity: null,
      routeId: UPLOAD_PROVIDER,
      seed: null,
      model: matted.model,
    };
  }

  private async fromRoutes(
    shot: ShotWithAvatar,
    onSpend: (costUsd: number) => void,
  ): Promise<Attempt> {
    const avatar = shot.avatar;
    const routes: AvatarImageRoute[] = await this.routes.forUser(
      avatar.ownerId,
    );
    const candidate = shot.group === 'candidate';
    const anchor = candidate ? null : await this.anchorImage(avatar);
    const references = [
      ...(anchor ? [anchor] : candidate ? await this.photos(avatar) : []),
      ...(await this.styleReference(avatar)),
    ];
    const threshold = likenessThreshold();
    const tries = 1 + likenessRetries();
    const baseSeed = shot.seed ?? avatar.seed;
    let best: Attempt | null = null;
    for (let index = 0; index < tries; index += 1) {
      let result;
      try {
        result = await generateWithFallback(routes, {
          prompt: shot.prompt,
          references,
          seed: baseSeed === null ? null : baseSeed + index * 1000,
        });
      } catch (error) {
        if (best && error instanceof NoAvatarRouteError) break;
        throw error;
      }
      onSpend(result.costUsd);
      const matted = await this.matte.matte(
        result.bytes,
        shot.slot === 'sheet' ? 'full' : avatar.framing,
        backdropFor(avatar.description),
      );
      const similarity = anchor
        ? (await this.matte.likeness(anchor, matted.png, avatar.kind)).score
        : null;
      const attempt: Attempt = {
        png: matted.png,
        valid: matted.valid,
        reasons: matted.reasons,
        similarity,
        routeId: result.routeId,
        seed: result.seed,
        model: matted.model,
      };
      best = betterShot(best, attempt);
      if (shotPasses(attempt, threshold)) break;
    }
    if (!best) throw new Error('No se generó ninguna imagen.');
    return best;
  }

  private async store(
    shot: ShotWithAvatar,
    outcome: Attempt,
    spent: number,
  ): Promise<void> {
    const fileName = await writeAvatarFile(
      shot.avatarId,
      safeShotFileName(shot.slot, shot.attempts),
      outcome.png,
    );
    const threshold = likenessThreshold();
    const updated = await this.prisma.avatarShot.updateMany({
      where: { id: shot.id, status: 'generating' },
      data: {
        status: 'review',
        path: fileName,
        provider: outcome.routeId,
        seed: outcome.seed,
        similarity: outcome.similarity,
        failureReason: null,
        costUsd: this.total(shot, spent),
        validation: {
          valid: outcome.valid,
          reasons: [...outcome.reasons],
          model: outcome.model,
          warning: reviewWarning(outcome, threshold),
        },
      },
    });
    if (updated.count === 0) {
      await removeAvatarFile(shot.avatarId, fileName);
      return;
    }
    if (shot.path && shot.path !== fileName)
      await removeAvatarFile(shot.avatarId, shot.path);
  }

  private total(shot: AvatarShot, spent: number): Prisma.Decimal {
    return new Prisma.Decimal(
      Number(shot.costUsd ?? 0) + spent,
    ).toDecimalPlaces(4);
  }

  private async anchorImage(avatar: Avatar): Promise<Buffer | null> {
    if (!avatar.anchorShotId) return null;
    const anchor = await this.prisma.avatarShot.findUnique({
      where: { id: avatar.anchorShotId },
    });
    return anchor?.path
      ? readAvatarFile(avatar.id, anchor.path).catch(() => null)
      : null;
  }

  private async photos(avatar: Avatar): Promise<Buffer[]> {
    const files = sourceFiles(avatar.sourcePaths).slice(
      0,
      MAX_PHOTO_REFERENCES,
    );
    return Promise.all(files.map(file => readAvatarFile(avatar.id, file)));
  }

  private async styleReference(avatar: Avatar): Promise<Buffer[]> {
    if (!avatar.styleRefPath) return [];
    const bytes = await readAvatarFile(avatar.id, avatar.styleRefPath).catch(
      () => null,
    );
    return bytes ? [bytes] : [];
  }
}
