import {
  BadGatewayException,
  BadRequestException,
  Injectable,
} from '@nestjs/common';
import { PrismaService } from '../../../common/infrastructure/database/prisma.service';
import { ScriptDraftService } from '../../render/application/script-draft.service';
import {
  MAX_SOURCE_PHOTOS,
  VISION_STYLE_PROMPT,
  assertConsent,
  cleanModelLine,
  enhanceDescriptionPrompt,
  imageExtension,
  nextSourceName,
} from '../domain/avatar-source';
import {
  AVATAR_DESCRIPTION_MAX,
  normalizeAvatarDescription,
} from '../domain/avatar.rules';
import {
  removeAvatarFile,
  writeAvatarFile,
} from '../infrastructure/avatar-storage';
import { AvatarVisionClient } from '../infrastructure/avatar-vision.client';
import { asBadRequest, AvatarsService } from './avatars.service';
import type { AvatarView } from './avatar.view';

const MIME: Record<string, string> = {
  png: 'image/png',
  jpg: 'image/jpeg',
  webp: 'image/webp',
};
const STYLE_PROMPT_MAX = 400;

const files = (raw: unknown): string[] =>
  Array.isArray(raw)
    ? raw.filter((item): item is string => typeof item === 'string')
    : [];

/** What the avatar starts from: photos with consent, a style reference and «Mejorar con IA» (AV-1.10, AV-2.3). */
@Injectable()
export class AvatarSourcesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly avatars: AvatarsService,
    private readonly vision: AvatarVisionClient,
    private readonly scripts: ScriptDraftService,
  ) {}

  async addPhoto(
    userId: number,
    id: string,
    bytes: Buffer,
    consent: unknown,
  ): Promise<AvatarView> {
    const avatar = await this.avatars.require(userId, id);
    const extension = asBadRequest(() => {
      assertConsent(consent);
      return imageExtension(bytes);
    });
    const current = files(avatar.sourcePaths);
    if (current.length >= MAX_SOURCE_PHOTOS) {
      throw new BadRequestException({
        code: 'AVATAR_PHOTOS',
        message: `Sube hasta ${MAX_SOURCE_PHOTOS} fotos.`,
      });
    }
    const name = await writeAvatarFile(
      id,
      nextSourceName(current, extension),
      bytes,
    );
    await this.prisma.avatar.update({
      where: { id },
      data: {
        sourcePaths: [...current, name],
        consentAt: avatar.consentAt ?? new Date(),
      },
    });
    return this.avatars.get(userId, id);
  }

  async removePhoto(
    userId: number,
    id: string,
    index: number,
  ): Promise<AvatarView> {
    const avatar = await this.avatars.require(userId, id);
    const current = files(avatar.sourcePaths);
    const target = current[index];
    if (target) {
      await removeAvatarFile(id, target);
      await this.prisma.avatar.update({
        where: { id },
        data: { sourcePaths: current.filter((_, at) => at !== index) },
      });
    }
    return this.avatars.get(userId, id);
  }

  /** Stores the style reference and describes its style with a vision model when there is one (AV-1.10). */
  async setStyleReference(
    userId: number,
    id: string,
    bytes: Buffer | null,
  ): Promise<AvatarView> {
    const avatar = await this.avatars.require(userId, id);
    if (avatar.styleRefPath) await removeAvatarFile(id, avatar.styleRefPath);
    if (!bytes || bytes.length === 0) {
      await this.prisma.avatar.update({
        where: { id },
        data: { styleRefPath: null, stylePrompt: null },
      });
      return this.avatars.get(userId, id);
    }
    const extension = asBadRequest(() => imageExtension(bytes));
    const name = await writeAvatarFile(id, `style.${extension}`, bytes);
    const described = await this.vision.describe(
      userId,
      bytes,
      MIME[extension],
      VISION_STYLE_PROMPT,
    );
    await this.prisma.avatar.update({
      where: { id },
      data: {
        styleRefPath: name,
        stylePrompt: described
          ? cleanModelLine(described, STYLE_PROMPT_MAX)
          : null,
      },
    });
    return this.avatars.get(userId, id);
  }

  /** «Mejorar con IA»: a richer description from the user's script model (AV-2.3). */
  async enhanceDescription(
    userId: number,
    kind: string,
    description: unknown,
  ): Promise<{ description: string }> {
    const text = asBadRequest(() => normalizeAvatarDescription(description));
    const { text: reply } = await this.scripts.complete(
      enhanceDescriptionPrompt(kind, text),
      { id: userId },
    );
    const cleaned = cleanModelLine(reply, AVATAR_DESCRIPTION_MAX);
    if (!cleaned)
      throw new BadGatewayException('El modelo no devolvió una descripción.');
    return { description: cleaned };
  }
}
