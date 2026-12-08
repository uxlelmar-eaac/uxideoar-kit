import {
  Body,
  Controller,
  Get,
  Ip,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { AuthPayload } from '../../auth/contracts/auth-payload.interface';
import { CurrentUser } from '../../auth/security/decorators/current-user.decorator';
import { Roles } from '../../auth/security/decorators/roles.decorator';
import { JwtAuthGuard } from '../../auth/security/guards/jwt-auth.guard';
import { RolesGuard } from '../../auth/security/guards/roles.guard';
import { ModuleAccessGuard } from '../../access/presentation/module-access.guard';
import { RequiresModule } from '../../access/presentation/requires-module.decorator';
import { ListAuditLogsUseCase } from '../application/list-audit-logs.use-case';
import { PurgeAuditLogsUseCase } from '../application/purge-audit-logs.use-case';
import { StructuredAuditLogger } from '../infrastructure/structured-audit-logger.service';
import { PurgeAuditLogsDto } from './dto/purge-audit-logs.dto';
import { QueryAuditLogsDto } from './dto/query-audit-logs.dto';

const AUDIT_MODULE = 'audit';

@ApiTags('audit-logs')
@ApiBearerAuth()
@RequiresModule('audit')
@Controller('audit-logs')
export class AuditLogsController {
  constructor(
    private readonly listAuditLogs: ListAuditLogsUseCase,
    private readonly purgeAuditLogs: PurgeAuditLogsUseCase,
    private readonly auditLogger: StructuredAuditLogger,
  ) {}

  @Get()
  @UseGuards(JwtAuthGuard, RolesGuard, ModuleAccessGuard)
  @Roles('ROOT', 'AUDITOR', 'LOG_MANAGER')
  @ApiOperation({
    summary: 'Listar y filtrar logs de auditoría',
    description:
      'ROOT, AUDITOR y LOG_MANAGER. Solo lectura; no altera el almacén. `errorStack` solo se devuelve a ROOT. Solo ROOT puede purgar.',
  })
  async list(
    @Query() query: QueryAuditLogsDto,
    @CurrentUser() actor?: AuthPayload,
  ) {
    return this.listAuditLogs.execute({
      page: query.page,
      limit: query.limit,
      level: query.level,
      action: query.action,
      actorUserId: query.actorUserId,
      correlationId: query.correlationId,
      result: query.result,
      from: query.from ? new Date(query.from) : undefined,
      to: query.to ? new Date(query.to) : undefined,
      // El stack trace expone rutas y estructura interna del servidor: solo ROOT.
      includeErrorStack: actor?.role === 'ROOT',
    });
  }

  @Post('purge')
  @UseGuards(JwtAuthGuard, RolesGuard, ModuleAccessGuard)
  @Roles('ROOT')
  @ApiOperation({
    summary: 'Purgar logs anteriores a una fecha',
    description:
      'Solo ROOT. Operación destructiva para gobernanza/retención; LOG_MANAGER no autorizado. La propia purga queda auditada.',
  })
  async purge(
    @Body() body: PurgeAuditLogsDto,
    @CurrentUser() actor?: AuthPayload,
    @Ip() ip?: string,
  ) {
    const before = new Date(body.before);

    try {
      const result = await this.purgeAuditLogs.execute(before);

      // La purga es la única acción que destruye rastro: debe dejar el suyo.
      // Se usa `emitAndWait` para que el registro se escriba SIEMPRE después
      // del borrado (si se emitiera antes, la propia purga podría eliminarlo).
      await this.auditLogger.emitAndWait({
        level: 'CRITICAL',
        action: 'audit.purge',
        result: 'SUCCESS',
        message: `Purga de logs de auditoría anteriores a ${before.toISOString()}`,
        actorUserId: actor?.sub,
        actorEmail: actor?.email,
        module: AUDIT_MODULE,
        ip,
        context: { before: before.toISOString(), deleted: result.deleted },
      });

      return result;
    } catch (error) {
      this.auditLogger.emit({
        level: 'CRITICAL',
        action: 'audit.purge',
        result: 'FAILURE',
        message: `Fallo al purgar logs de auditoría anteriores a ${before.toISOString()}`,
        actorUserId: actor?.sub,
        actorEmail: actor?.email,
        module: AUDIT_MODULE,
        ip,
        context: { before: before.toISOString() },
        errorStack: error instanceof Error ? error.stack : undefined,
      });
      throw error;
    }
  }
}
