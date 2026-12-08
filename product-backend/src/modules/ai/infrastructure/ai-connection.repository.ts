import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../../common/infrastructure/database/prisma.service';

/** One stored connection, ciphertext included: only the service may open it. */
export interface AiConnectionRecord {
  readonly providerId: string;
  readonly mode: string;
  readonly secretCipher: string | null;
  readonly baseUrl: string;
  readonly model: string;
  readonly status: string;
  readonly scriptSlot: boolean;
  readonly lastVerifiedAt: Date | null;
  readonly lastError: string | null;
  readonly accessCipher: string | null;
  readonly accessExpiresAt: Date | null;
  readonly oauthSubject: string | null;
}

/** What a finished Google sign-in leaves behind, before a project is chosen. */
export interface AiOAuthSignIn {
  readonly providerId: string;
  readonly refreshCipher: string;
  readonly accessCipher: string;
  readonly accessExpiresAt: Date;
  readonly oauthSubject: string | null;
  readonly model: string;
  readonly status: string;
}

export interface AiConnectionUpsert {
  readonly providerId: string;
  readonly mode: string;
  readonly secretCipher: string | null;
  readonly baseUrl: string;
  readonly model: string;
}

@Injectable()
export class AiConnectionRepository {
  constructor(private readonly prisma: PrismaService) {}

  /** Clips a user asked from one provider since a moment (a retry reuses and refreshes its row). */
  countClipsSince(userId: number, providerId: string, since: Date): Promise<number> {
    return this.prisma.sceneClip.count({
      where: { ownerId: userId, providerId, updatedAt: { gte: since } },
    });
  }

  listForUser(userId: number): Promise<AiConnectionRecord[]> {
    return this.prisma.userAiConnection.findMany({
      where: { userId },
      orderBy: { providerId: 'asc' },
    });
  }

  findForUser(userId: number, providerId: string): Promise<AiConnectionRecord | null> {
    return this.prisma.userAiConnection.findUnique({
      where: { userId_providerId: { userId, providerId } },
    });
  }

  upsert(userId: number, connection: AiConnectionUpsert): Promise<AiConnectionRecord> {
    return this.prisma.userAiConnection.upsert({
      where: { userId_providerId: { userId, providerId: connection.providerId } },
      create: {
        userId,
        providerId: connection.providerId,
        mode: connection.mode,
        secretCipher: connection.secretCipher,
        baseUrl: connection.baseUrl,
        model: connection.model,
        status: 'UNVERIFIED',
      },
      update: {
        mode: connection.mode,
        secretCipher: connection.secretCipher,
        baseUrl: connection.baseUrl,
        model: connection.model,
        status: 'UNVERIFIED',
        lastError: null,
        accessCipher: null,
        accessExpiresAt: null,
        oauthSubject: null,
      },
    });
  }

  /**
   * Stores a fresh OAuth sign-in. The base URL stays empty until the user
   * picks a project, and the status keeps the row out of the studio.
   */
  saveOAuthSignIn(userId: number, signIn: AiOAuthSignIn): Promise<AiConnectionRecord> {
    const data = {
      mode: 'oauth',
      secretCipher: signIn.refreshCipher,
      accessCipher: signIn.accessCipher,
      accessExpiresAt: signIn.accessExpiresAt,
      oauthSubject: signIn.oauthSubject,
      baseUrl: '',
      model: signIn.model,
      status: signIn.status,
      lastError: null,
    };
    return this.prisma.userAiConnection.upsert({
      where: { userId_providerId: { userId, providerId: signIn.providerId } },
      create: { userId, providerId: signIn.providerId, ...data },
      update: data,
    });
  }

  /** Points a signed-in OAuth connection at the user's project. Tokens stay. */
  async bindOAuthTarget(
    userId: number,
    providerId: string,
    target: { baseUrl: string; model: string },
  ): Promise<void> {
    await this.prisma.userAiConnection.update({
      where: { userId_providerId: { userId, providerId } },
      data: { baseUrl: target.baseUrl, model: target.model, status: 'UNVERIFIED', lastError: null },
    });
  }

  async saveAccessToken(
    userId: number,
    providerId: string,
    accessCipher: string,
    accessExpiresAt: Date,
  ): Promise<void> {
    await this.prisma.userAiConnection.update({
      where: { userId_providerId: { userId, providerId } },
      data: { accessCipher, accessExpiresAt },
    });
  }

  /** Marks one saved connection as the script slot and clears the rest. */
  async focusScriptSlot(userId: number, providerId: string): Promise<void> {
    await this.prisma.$transaction([
      this.prisma.userAiConnection.updateMany({
        where: { userId },
        data: { scriptSlot: false },
      }),
      this.prisma.userAiConnection.update({
        where: { userId_providerId: { userId, providerId } },
        data: { scriptSlot: true },
      }),
    ]);
  }

  async markVerified(userId: number, providerId: string, error: string | null): Promise<void> {
    await this.prisma.userAiConnection.update({
      where: { userId_providerId: { userId, providerId } },
      data: {
        status: error ? 'INVALID' : 'OK',
        lastVerifiedAt: new Date(),
        lastError: error,
      },
    });
  }

  async delete(userId: number, providerId: string): Promise<boolean> {
    const { count } = await this.prisma.userAiConnection.deleteMany({
      where: { userId, providerId },
    });
    return count === 1;
  }

  /** Every connection, for the root panel: no secret ever leaves this layer. */
  listAll(): Promise<
    Array<{ userId: number; providerId: string; status: string; email: string; model: string }>
  > {
    return this.prisma.userAiConnection
      .findMany({
        select: {
          userId: true,
          providerId: true,
          status: true,
          model: true,
          user: { select: { email: true } },
        },
        orderBy: [{ userId: 'asc' }, { providerId: 'asc' }],
      })
      .then((rows) =>
        rows.map((row) => ({
          userId: row.userId,
          providerId: row.providerId,
          status: row.status,
          model: row.model,
          email: row.user.email,
        })),
      );
  }
}
