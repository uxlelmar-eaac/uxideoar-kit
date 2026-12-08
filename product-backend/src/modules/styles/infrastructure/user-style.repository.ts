import { Injectable } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import { PrismaService } from '../../../common/infrastructure/database/prisma.service';
import type { StyleCard } from '../domain/style-card';
import { assertStyleCardShape } from '../domain/style-card.validation';

@Injectable()
export class UserStyleRepository {
  constructor(private readonly prisma: PrismaService) {}

  async listActive(ownerId: number): Promise<StyleCard[]> {
    const rows = await this.prisma.userStyle.findMany({
      where: { ownerId, archivedAt: null },
      orderBy: { createdAt: 'asc' },
    });
    return rows.map((row) => {
      const card = assertStyleCardShape(row.cardJson, {
        allowMetaWithoutStages: true,
      });
      return { ...card, id: row.styleId, owned: true };
    });
  }

  async findActive(
    ownerId: number,
    styleId: string,
  ): Promise<{ card: StyleCard; skillMarkdown: string } | null> {
    const row = await this.prisma.userStyle.findFirst({
      where: { ownerId, styleId, archivedAt: null },
    });
    if (!row) return null;
    const card = assertStyleCardShape(row.cardJson, {
      allowMetaWithoutStages: true,
    });
    return {
      card: { ...card, id: row.styleId, owned: true },
      skillMarkdown: row.skillMarkdown,
    };
  }

  async upsert(input: {
    ownerId: number;
    styleId: string;
    card: StyleCard;
    skillMarkdown: string;
  }): Promise<StyleCard> {
    const { owned: _owned, ...rest } = input.card;
    const cardJson = JSON.parse(JSON.stringify(rest)) as Prisma.InputJsonValue;
    await this.prisma.userStyle.upsert({
      where: {
        ownerId_styleId: { ownerId: input.ownerId, styleId: input.styleId },
      },
      create: {
        ownerId: input.ownerId,
        styleId: input.styleId,
        cardJson,
        skillMarkdown: input.skillMarkdown,
      },
      update: {
        cardJson,
        skillMarkdown: input.skillMarkdown,
        archivedAt: null,
      },
    });
    return { ...input.card, id: input.styleId, owned: true };
  }

  async archive(ownerId: number, styleId: string): Promise<boolean> {
    const result = await this.prisma.userStyle.updateMany({
      where: { ownerId, styleId, archivedAt: null },
      data: { archivedAt: new Date() },
    });
    return result.count > 0;
  }
}
