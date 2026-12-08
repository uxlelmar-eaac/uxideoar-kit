import { ApiProperty } from '@nestjs/swagger';
import { IsISO8601 } from 'class-validator';

export class PurgeAuditLogsDto {
  @ApiProperty({
    description:
      'Elimina todos los registros con createdAt estrictamente anteriores a esta fecha (ISO 8601). Solo ROOT.',
    example: '2024-01-01T00:00:00.000Z',
  })
  @IsISO8601()
  before!: string;
}
