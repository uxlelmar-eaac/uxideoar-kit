import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../../common/infrastructure/database/prisma.service';

/** Timeout del ping a la BD. Debe ser < al `timeout` del healthcheck de Docker (10s). */
export const DATABASE_PING_TIMEOUT_MS = 2000;

@Injectable()
export class HealthRepository {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Ping a la base de datos con timeout.
   *
   * Sin timeout, una BD que acepta la conexión TCP pero no responde (pool
   * agotado, réplica bloqueada) dejaba la petición de health colgada hasta el
   * timeout del cliente HTTP, y el healthcheck del contenedor nunca fallaba.
   */
  async pingDatabase(
    timeoutMs: number = DATABASE_PING_TIMEOUT_MS,
  ): Promise<boolean> {
    let timer: NodeJS.Timeout | undefined;

    const timeout = new Promise<false>(resolve => {
      timer = setTimeout(() => resolve(false), timeoutMs);
      // No mantiene vivo el event loop si la app se está apagando.
      timer.unref?.();
    });

    const ping = Promise.resolve(this.prisma.$queryRaw`SELECT 1`)
      .then(() => true)
      .catch(() => false);

    try {
      return await Promise.race([ping, timeout]);
    } finally {
      if (timer) clearTimeout(timer);
    }
  }
}
