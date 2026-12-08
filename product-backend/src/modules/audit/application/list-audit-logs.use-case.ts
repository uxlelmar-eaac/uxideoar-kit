import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../../common/infrastructure/database/prisma.service';
import type { AuditLogLevel } from '../domain/audit-log-level';
import type { AuditLogResult } from '../domain/audit-log-result';

export type ListAuditLogsQuery = {
  page: number;
  limit: number;
  level?: AuditLogLevel;
  action?: string;
  actorUserId?: number;
  correlationId?: string;
  result?: AuditLogResult;
  from?: Date;
  to?: Date;
  /**
   * Incluye `errorStack` en la respuesta. SOLO debe activarse para ROOT: un
   * stack trace revela rutas del servidor, nombres de fichero y fragmentos de
   * consulta, y AUDITOR/LOG_MANAGER no necesitan ese detalle para su función.
   */
  includeErrorStack?: boolean;
};

export type AuditLogListItem = {
  id: string;
  createdAt: Date;
  level: AuditLogLevel;
  action: string;
  message: string | null;
  result: AuditLogResult;
  actorUserId: number | null;
  actorEmail: string | null;
  correlationId: string | null;
  ip: string | null;
  userAgent: string | null;
  module: string | null;
  context: unknown;
  errorCode: string | null;
  /** Presente únicamente cuando el solicitante es ROOT. */
  errorStack?: string | null;
  durationMs: number | null;
};

/** Campos visibles para cualquier rol autorizado a leer auditoría. */
const BASE_SELECT = {
  id: true,
  createdAt: true,
  level: true,
  action: true,
  message: true,
  result: true,
  actorUserId: true,
  actorEmail: true,
  correlationId: true,
  ip: true,
  userAgent: true,
  module: true,
  context: true,
  errorCode: true,
  durationMs: true,
} as const;

@Injectable()
export class ListAuditLogsUseCase {
  constructor(private readonly prisma: PrismaService) {}

  async execute(query: ListAuditLogsQuery): Promise<{
    items: AuditLogListItem[];
    total: number;
    page: number;
    limit: number;
  }> {
    const { page, limit, includeErrorStack = false } = query;
    const skip = (page - 1) * limit;

    const where = {
      ...(query.level ? { level: query.level } : {}),
      ...(query.action ? { action: query.action } : {}),
      ...(query.actorUserId != null ? { actorUserId: query.actorUserId } : {}),
      ...(query.correlationId ? { correlationId: query.correlationId } : {}),
      ...(query.result ? { result: query.result } : {}),
      ...((query.from || query.to) && {
        createdAt: {
          ...(query.from ? { gte: query.from } : {}),
          ...(query.to ? { lte: query.to } : {}),
        },
      }),
    };

    // El stack se excluye del `select`, no se borra después: así nunca llega a
    // salir de la base de datos para quien no debe verlo.
    const select = includeErrorStack
      ? { ...BASE_SELECT, errorStack: true }
      : BASE_SELECT;

    const [items, total] = await this.prisma.$transaction([
      this.prisma.auditLog.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip,
        take: limit,
        select,
      }),
      this.prisma.auditLog.count({ where }),
    ]);

    return {
      items: items,
      total,
      page,
      limit,
    };
  }
}
