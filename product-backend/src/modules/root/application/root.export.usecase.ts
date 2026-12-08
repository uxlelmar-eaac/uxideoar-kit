import { Injectable } from '@nestjs/common';
import {
  buildUsersCsvContent,
  ROOT_USER_EXPORT_HEADERS,
} from '../domain/export-users.format';
import { RootRepository } from '../infrastructure/root.repository';
import { RootActor, RootAuditService } from './root.audit.service';

/** Tamaño máximo de página de la exportación. Coincide con el límite de un solo lote. */
export const USERS_EXPORT_PAGE_SIZE = 10_000;

export interface ExportUsersOptions {
  format?: 'json' | 'csv';
  role?: string;
  includeDeleted?: boolean;
  page?: number;
  limit?: number;
}

/**
 * Exportación de usuarios del panel ROOT.
 *
 * Extraído de `root.service.ts` (R-19). Dato personal en masa: siempre
 * auditada. La respuesta es paginada y explícita: `pagination.truncated`
 * indica si quedan más filas y `pagination.nextPage` cómo obtenerlas (antes se
 * truncaba en 10.000 filas sin avisar).
 */
@Injectable()
export class RootExportUsecase {
  constructor(
    private readonly rootRepository: RootRepository,
    private readonly audit: RootAuditService,
  ) {}

  async exportUsers(options: ExportUsersOptions = {}, actor?: RootActor) {
    const { format = 'json', role, includeDeleted = false, page = 1 } = options;

    const limit = Math.min(
      Math.max(options.limit ?? USERS_EXPORT_PAGE_SIZE, 1),
      USERS_EXPORT_PAGE_SIZE,
    );
    const safePage = Math.max(page, 1);
    const skip = (safePage - 1) * limit;

    const { users, total } = await this.rootRepository.findAllUsersWithCount({
      skip,
      take: limit,
      role,
      includeDeleted,
    });

    const exported = users.length;
    const truncated = skip + exported < total;

    const pagination = {
      page: safePage,
      limit,
      total,
      exported,
      truncated,
      nextPage: truncated ? safePage + 1 : null,
      ...(truncated
        ? {
            warning: `La exportación devuelve ${exported} de ${total} usuarios. Solicita la página ${
              safePage + 1
            } para continuar.`,
          }
        : {}),
    };

    this.audit.audit(actor, {
      action: 'root.users.export',
      level: 'WARNING',
      message: `ROOT exportó ${exported} usuarios (formato ${format})`,
      context: {
        format,
        role: role ?? null,
        includeDeleted,
        page: safePage,
        limit,
        total,
        exported,
        truncated,
      },
    });

    if (format === 'csv') {
      const content = buildUsersCsvContent(users as Record<string, unknown>[], [
        ...ROOT_USER_EXPORT_HEADERS,
      ]);
      return { format: 'csv' as const, content, pagination };
    }

    return { format: 'json' as const, users, pagination };
  }
}
