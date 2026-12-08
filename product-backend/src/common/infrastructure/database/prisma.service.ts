import { Injectable, OnModuleInit, OnModuleDestroy } from '@nestjs/common';
import { PrismaClient, type Prisma } from '@prisma/client';
import { softDeleteExtension } from './soft-delete.extension';
import { PRISMA_DEFAULT_OMIT } from './library-folder-omit';

/**
 * Por defecto no logueamos SQL: el worker de render hace polling cada ~2s y
 * `query` inunda la consola. Activa `PRISMA_LOG_QUERIES=true` solo cuando
 * necesites depurar consultas.
 */
function resolvePrismaLogLevels(): Prisma.LogLevel[] {
  const levels: Prisma.LogLevel[] = ['warn', 'error'];
  const env = process.env.NODE_ENV;
  if (env === 'development' || env === 'test') {
    levels.unshift('info');
  }
  if (process.env.PRISMA_LOG_QUERIES === 'true') {
    levels.unshift('query');
  }
  return levels;
}

@Injectable()
export class PrismaService
  extends PrismaClient
  implements OnModuleInit, OnModuleDestroy
{
  constructor() {
    super({
      log: resolvePrismaLogLevels(),
      // The studio lists keep working before `library_folders` and
      // `subtitle_styles` are migrated.
      omit: PRISMA_DEFAULT_OMIT,
    });
  }

  private _extended?: ReturnType<PrismaService['buildExtendedClient']>;

  /**
   * Cliente extendido (memoizado) con el filtrado de borrado lógico automático.
   * Úsalo para todo acceso al modelo `User`: `this.prisma.x.user.findMany(...)`.
   * Para incluir borrados, envuelve los args con `withDeleted(...)`.
   */
  get x() {
    if (!this._extended) {
      this._extended = this.buildExtendedClient();
    }
    return this._extended;
  }

  private buildExtendedClient() {
    return this.$extends(softDeleteExtension);
  }

  async onModuleInit() {
    await this.$connect();
  }

  async onModuleDestroy() {
    await this.$disconnect();
  }
}
