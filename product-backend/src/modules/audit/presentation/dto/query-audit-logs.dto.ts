import { ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  IsIn,
  IsInt,
  IsISO8601,
  IsOptional,
  IsString,
  Max,
  Min,
} from 'class-validator';
import { AUDIT_LOG_LEVELS } from '../../domain/audit-log-level';
import { AUDIT_LOG_RESULTS } from '../../domain/audit-log-result';

export class QueryAuditLogsDto {
  @ApiPropertyOptional({ default: 1, minimum: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page = 1;

  @ApiPropertyOptional({ default: 20, minimum: 1, maximum: 100 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  limit = 20;

  @ApiPropertyOptional({ enum: AUDIT_LOG_LEVELS })
  @IsOptional()
  @IsIn([...AUDIT_LOG_LEVELS])
  level?: (typeof AUDIT_LOG_LEVELS)[number];

  @ApiPropertyOptional({ example: 'auth.login' })
  @IsOptional()
  @IsString()
  action?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  actorUserId?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  correlationId?: string;

  @ApiPropertyOptional({ enum: AUDIT_LOG_RESULTS })
  @IsOptional()
  @IsIn([...AUDIT_LOG_RESULTS])
  result?: (typeof AUDIT_LOG_RESULTS)[number];

  @ApiPropertyOptional({ description: 'ISO 8601, inicio de rango' })
  @IsOptional()
  @IsISO8601()
  from?: string;

  @ApiPropertyOptional({ description: 'ISO 8601, fin de rango' })
  @IsOptional()
  @IsISO8601()
  to?: string;
}
