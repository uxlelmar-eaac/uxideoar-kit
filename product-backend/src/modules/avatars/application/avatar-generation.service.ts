import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma, type Avatar, type AvatarShot } from '@prisma/client';
import { randomInt } from 'node:crypto';
import { PrismaService } from '../../../common/infrastructure/database/prisma.service';
import { candidatePrompt, shotPrompt } from '../domain/avatar-prompt';
import {
  candidateSlot,
  isCandidateSlot,
  nextCustomSlot,
  parseSetTemplate,
  planSetSlots,
  shotSpec,
} from '../domain/avatar-shot-catalog';
import {
  ANCHOR_CANDIDATE_COUNT,
  CUSTOM_SHOT_PROMPT_MAX,
} from '../domain/avatar.rules';
import {
  readAvatarFile,
  removeAvatarFile,
  safeShotFileName,
  writeAvatarFile,
} from '../infrastructure/avatar-storage';
import { BUSY, brandStyleOf, findShot } from './avatar-shot.helpers';
import { SOURCE_PROMPT_PREFIX, UPLOAD_PROVIDER } from './avatar-shot.processor';
import { refreshAvatarStatus } from './avatar-status';
import { AvatarsService } from './avatars.service';
import type { AvatarView } from './avatar.view';

const PHOTO_PROMPT =
  'Same person as the reference photos: keep the face, hair and likeness';

export interface SetPlanInput {
  readonly templateId?: string;
  readonly add?: readonly string[];
  readonly remove?: readonly string[];
}

const sources = (raw: unknown): string[] =>
  Array.isArray(raw)
    ? raw.filter((item): item is string => typeof item === 'string')
    : [];

/**
 * What the user asks the generator for: anchor candidates, the anchor,
 * the set, free shots, regenerations, approvals and cancelling (AV-2.3 to
 * AV-2.8, AV-5.1, AV-5.2). Work itself happens in the queue worker.
 */
@Injectable()
export class AvatarGenerationService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly avatars: AvatarsService,
  ) {}

  /** Four anchor candidates from the text (and the photos when there are), or the photos themselves. */
  async requestCandidates(
    userId: number,
    id: string,
    fromPhotos = false,
  ): Promise<AvatarView> {
    const avatar = await this.avatars.require(userId, id);
    const shots = await this.shots(id);
    if (
      shots.some(
        shot => shot.group === 'candidate' && BUSY.includes(shot.status),
      )
    ) {
      throw new ConflictException(
        'Espera a que terminen las candidatas actuales.',
      );
    }
    await this.dropShots(shots.filter(shot => shot.group === 'candidate'));
    const photos = sources(avatar.sourcePaths);
    if (fromPhotos && photos.length === 0)
      throw new NotFoundException('Sube al menos una foto primero.');
    const seed = randomInt(1, 2_000_000_000);
    await this.prisma.avatar.update({
      where: { id },
      data: { seed: avatar.seed ?? seed },
    });
    const brand = await brandStyleOf(this.prisma, avatar);
    const base = candidatePrompt(avatar, avatar.anchorSlot, brand);
    const rows: Prisma.AvatarShotCreateManyInput[] = fromPhotos
      ? photos.slice(0, ANCHOR_CANDIDATE_COUNT).map((file, index) => ({
          avatarId: id,
          group: 'candidate',
          slot: candidateSlot(index),
          prompt: `${SOURCE_PROMPT_PREFIX}${file}`,
          provider: UPLOAD_PROVIDER,
        }))
      : Array.from({ length: ANCHOR_CANDIDATE_COUNT }, (_, index) => ({
          avatarId: id,
          group: 'candidate',
          slot: candidateSlot(index),
          prompt: photos.length > 0 ? `${PHOTO_PROMPT}. ${base}` : base,
          seed: seed + index * 7919,
        }));
    await this.prisma.avatarShot.createMany({ data: rows });
    return this.done(userId, id);
  }

  /** The chosen candidate becomes the anchor shot; the others are discarded (kept 7 days). */
  async chooseAnchor(
    userId: number,
    id: string,
    shotId: string,
  ): Promise<AvatarView> {
    const avatar = await this.avatars.require(userId, id);
    const candidate = await findShot(this.prisma, id, shotId);
    if (!isCandidateSlot(candidate.slot) || !candidate.path) {
      throw new ConflictException('Elige una candidata que ya tenga imagen.');
    }
    const existing = await this.prisma.avatarShot.findUnique({
      where: { avatarId_slot: { avatarId: id, slot: avatar.anchorSlot } },
    });
    const version = (existing?.attempts ?? 0) + 1;
    const fileName = await writeAvatarFile(
      id,
      safeShotFileName(avatar.anchorSlot, version),
      await readAvatarFile(id, candidate.path),
    );
    if (existing?.path && existing.path !== fileName)
      await removeAvatarFile(id, existing.path);
    const data = {
      group: shotSpec(avatar.anchorSlot)?.group ?? 'angle',
      prompt: candidate.prompt.startsWith(SOURCE_PROMPT_PREFIX)
        ? candidatePrompt(avatar, avatar.anchorSlot)
        : candidate.prompt,
      provider: candidate.provider,
      costUsd: candidate.costUsd,
      seed: candidate.seed,
      path: fileName,
      status: 'approved',
      attempts: version,
      validation: candidate.validation ?? Prisma.JsonNull,
      approvedAt: new Date(),
      failureReason: null,
      similarity: 1,
    };
    const anchor = existing
      ? await this.prisma.avatarShot.update({
          where: { id: existing.id },
          data,
        })
      : await this.prisma.avatarShot.create({
          data: { ...data, avatarId: id, slot: avatar.anchorSlot },
        });
    await this.prisma.avatarShot.updateMany({
      where: { avatarId: id, group: 'candidate' },
      data: { status: 'rejected', costUsd: new Prisma.Decimal(0) },
    });
    await this.prisma.avatar.update({
      where: { id },
      data: { anchorShotId: anchor.id, seed: candidate.seed ?? avatar.seed },
    });
    return this.done(userId, id);
  }

  /** Queues every slot of the template that the avatar does not have yet (AV-2.5). */
  async planSet(
    userId: number,
    id: string,
    input: SetPlanInput,
  ): Promise<AvatarView> {
    const avatar = await this.requireAnchored(userId, id);
    const templateId = parseSetTemplate(input.templateId ?? avatar.templateId);
    const slots = planSetSlots(
      templateId,
      input.add ?? [],
      input.remove ?? [],
    ).filter(slot => slot !== avatar.anchorSlot);
    const shots = await this.shots(id);
    const brand = await brandStyleOf(this.prisma, avatar);
    await this.prisma.avatar.update({ where: { id }, data: { templateId } });
    for (const slot of slots) {
      const current = shots.find(shot => shot.slot === slot);
      if (
        current &&
        current.status !== 'failed' &&
        current.status !== 'rejected'
      )
        continue;
      await this.queue(
        avatar,
        slot,
        shotPrompt(avatar, slot, { brandStyle: brand }),
        current,
      );
    }
    return this.done(userId, id);
  }

  /** One more shot: a catalog slot, or a free direction written by the user (AV-2.8, AV-2.9). */
  async addShot(
    userId: number,
    id: string,
    input: { slot?: string; prompt?: string },
  ): Promise<AvatarView> {
    const avatar = await this.requireAnchored(userId, id);
    const shots = await this.shots(id);
    const brand = await brandStyleOf(this.prisma, avatar);
    const direction =
      input.prompt?.trim().slice(0, CUSTOM_SHOT_PROMPT_MAX) ?? '';
    const slot =
      input.slot && shotSpec(input.slot)
        ? input.slot
        : direction
          ? nextCustomSlot(shots.map(shot => shot.slot))
          : null;
    if (!slot)
      throw new NotFoundException(
        'Elige una toma del catálogo o describe la toma libre.',
      );
    const current = shots.find(shot => shot.slot === slot);
    if (current && BUSY.includes(current.status))
      throw new ConflictException('Esa toma ya se está generando.');
    await this.queue(
      avatar,
      slot,
      shotPrompt(avatar, slot, {
        customDirection: direction || null,
        brandStyle: brand,
      }),
      current,
    );
    return this.done(userId, id);
  }

  private async queue(
    avatar: Avatar,
    slot: string,
    prompt: string,
    current: AvatarShot | undefined,
  ): Promise<void> {
    const group = shotSpec(slot)?.group ?? 'custom';
    if (current) {
      await this.prisma.avatarShot.update({
        where: { id: current.id },
        data: {
          status: 'queued',
          prompt,
          note: null,
          failureReason: null,
          approvedAt: null,
        },
      });
    } else {
      await this.prisma.avatarShot.create({
        data: { avatarId: avatar.id, group, slot, prompt, seed: avatar.seed },
      });
    }
  }

  private async requireAnchored(userId: number, id: string): Promise<Avatar> {
    const avatar = await this.avatars.require(userId, id);
    if (!avatar.anchorShotId)
      throw new ConflictException('Primero elige la imagen ancla.');
    return avatar;
  }

  private shots(avatarId: string): Promise<AvatarShot[]> {
    return this.prisma.avatarShot.findMany({
      where: { avatarId },
      orderBy: { createdAt: 'asc' },
    });
  }

  private async dropShots(shots: readonly AvatarShot[]): Promise<void> {
    for (const shot of shots)
      if (shot.path) await removeAvatarFile(shot.avatarId, shot.path);
    if (shots.length > 0)
      await this.prisma.avatarShot.deleteMany({
        where: { id: { in: shots.map(shot => shot.id) } },
      });
  }

  private async done(userId: number, id: string): Promise<AvatarView> {
    await refreshAvatarStatus(this.prisma, id);
    return this.avatars.get(userId, id);
  }
}
