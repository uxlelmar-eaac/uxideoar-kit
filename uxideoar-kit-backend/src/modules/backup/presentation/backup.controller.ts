import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Param,
  Post,
} from '@nestjs/common';
import { ApiOkResponse, ApiTags } from '@nestjs/swagger';
import {
  BackupUseCases,
  type BackupSummary,
} from '../application/backup.use-cases';
import { RestoreBackupUseCase } from '../application/restore-backup.use-case';

/**
 * Respaldos y restauración. `POST /backups/:id/restore` exige `{ confirm: true }`
 * (la UI añade además su propio modal explicativo).
 */
@Controller('backups')
@ApiTags('backups')
export class BackupController {
  constructor(
    private readonly backups: BackupUseCases,
    private readonly restoreUseCase: RestoreBackupUseCase,
  ) {}

  @Get()
  @ApiOkResponse({ type: [Object] })
  async list(): Promise<{ backups: BackupSummary[] }> {
    return { backups: await this.backups.list() };
  }

  @Post()
  async create(
    @Body() body: { includeRenders?: boolean },
  ): Promise<BackupSummary> {
    return this.backups.create(body?.includeRenders === true);
  }

  @Post(':id/restore')
  async restore(
    @Param('id') id: string,
    @Body() body: { confirm?: boolean },
  ): Promise<{ restoredId: string; restoredAt: string }> {
    if (body?.confirm !== true) {
      throw new BadRequestException('Falta { confirm: true } para restaurar.');
    }
    return this.restoreUseCase.execute(id);
  }
}
