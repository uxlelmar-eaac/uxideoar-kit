import { ConflictException, Injectable } from '@nestjs/common';
import { PrismaService } from '../../../common/infrastructure/database/prisma.service';
import { estimateSetCostUsd } from '../domain/avatar-image-route';
import { candidatePrompt, shotPrompt } from '../domain/avatar-prompt';
import { isCandidateSlot } from '../domain/avatar-shot-catalog';
import { normalizeShotNote } from '../domain/avatar.rules';
import { AvatarRoutes } from './avatar-routes';
import { BUSY, brandStyleOf, findShot, withNote } from './avatar-shot.helpers';
import { UPLOAD_PROVIDER } from './avatar-shot.processor';
import { refreshAvatarStatus } from './avatar-status';
import { AvatarsService } from './avatars.service';
import type { AvatarView } from './avatar.view';

export interface CostEstimate {
  readonly count: number;
  readonly routeId: string | null;
  readonly perImageUsd: number;
  readonly totalUsd: number;
  readonly routes: readonly { id: string; costUsd: number }[];
}

/** Review of generated shots: cost estimate, regenerate, approve, discard and cancel (AV-2.7, AV-5.1, AV-5.2). */
@Injectable()
export class AvatarReviewService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly avatars: AvatarsService,
    private readonly routes: AvatarRoutes,
  ) {}

  async estimate(
    userId: number,
    id: string,
    count: number,
  ): Promise<CostEstimate> {
    await this.avatars.require(userId, id);
    return this.estimateFor(userId, count);
  }

  /** Before the avatar exists (creation form): same estimate for the user's routes. */
  async estimateFor(userId: number, count: number): Promise<CostEstimate> {
    const routes = await this.routes.forUser(userId);
    const safeCount = Math.max(0, Math.min(200, Math.round(count)));
    const totalUsd = estimateSetCostUsd(routes, safeCount, false);
    return {
      count: safeCount,
      routeId: routes[0]?.id ?? null,
      perImageUsd: routes[0]?.estimatedCostUsd ?? 0,
      totalUsd,
      routes: routes.map(route => ({
        id: route.id,
        costUsd: route.estimatedCostUsd,
      })),
    };
  }

  /** Regenerate one shot with an optional correction note (AV-2.7). */
  async regenerate(
    userId: number,
    id: string,
    shotId: string,
    rawNote: unknown,
  ): Promise<AvatarView> {
    const avatar = await this.avatars.require(userId, id);
    const shot = await findShot(this.prisma, id, shotId);
    if (BUSY.includes(shot.status))
      throw new ConflictException('Esa toma ya se está generando.');
    const note = normalizeShotNote(rawNote);
    const brand = await brandStyleOf(this.prisma, avatar);
    const prompt =
      shot.group === 'candidate'
        ? shot.provider === UPLOAD_PROVIDER
          ? shot.prompt
          : [
              candidatePrompt(avatar, avatar.anchorSlot, brand),
              note ? `Correction: ${note}` : null,
            ]
              .filter(Boolean)
              .join('. ')
        : shot.group === 'custom'
          ? withNote(shot.prompt, note)
          : shotPrompt(avatar, shot.slot, { note, brandStyle: brand });
    await this.prisma.avatarShot.update({
      where: { id: shot.id },
      data: {
        status: 'queued',
        note,
        prompt,
        failureReason: null,
        approvedAt: null,
      },
    });
    return this.done(userId, id);
  }

  async approve(
    userId: number,
    id: string,
    shotId: string,
  ): Promise<AvatarView> {
    await this.avatars.require(userId, id);
    const shot = await findShot(this.prisma, id, shotId);
    if (isCandidateSlot(shot.slot) || !shot.path)
      throw new ConflictException('Solo se aprueban tomas del set con imagen.');
    await this.prisma.avatarShot.update({
      where: { id: shot.id },
      data: { status: 'approved', approvedAt: new Date() },
    });
    return this.done(userId, id);
  }

  async reject(
    userId: number,
    id: string,
    shotId: string,
  ): Promise<AvatarView> {
    const avatar = await this.avatars.require(userId, id);
    const shot = await findShot(this.prisma, id, shotId);
    if (shot.id === avatar.anchorShotId)
      throw new ConflictException(
        'El ancla no se descarta; elige otra candidata.',
      );
    await this.prisma.avatarShot.update({
      where: { id: shot.id },
      data: { status: 'rejected', approvedAt: null },
    });
    return this.done(userId, id);
  }

  /** Cancels everything still waiting in the queue; the shot in progress finishes (AV-5.2). */
  async cancel(userId: number, id: string): Promise<AvatarView> {
    await this.avatars.require(userId, id);
    await this.prisma.avatarShot.updateMany({
      where: { avatarId: id, status: 'queued' },
      data: { status: 'failed', failureReason: 'Cancelada por ti.' },
    });
    return this.done(userId, id);
  }

  private async done(userId: number, id: string): Promise<AvatarView> {
    await refreshAvatarStatus(this.prisma, id);
    return this.avatars.get(userId, id);
  }
}
