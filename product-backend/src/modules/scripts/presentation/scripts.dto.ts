import { Type } from 'class-transformer';
import { MIN_DURATION_SECONDS } from '../../render/domain/script-draft';
import {
  ArrayMaxSize,
  IsArray,
  IsIn,
  IsInt,
  IsObject,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
  MinLength,
  ValidateNested,
} from 'class-validator';
import { REWRITE_OPS, type RewriteOp } from '../domain/script-prompts';
import {
  VERSION_ORIGINS,
  type VersionOrigin,
} from '../application/script-snapshot';

const TONES = ['didactico', 'cercano', 'directo'] as const;

export class CreateScriptDto {
  @IsOptional()
  @IsString()
  @MaxLength(120)
  title?: string;

  @IsOptional()
  @IsString()
  @MaxLength(64)
  researchId?: string;

  @IsOptional()
  @IsString()
  @MaxLength(40)
  angleId?: string;

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(30)
  @IsString({ each: true })
  factIds?: string[];

  @IsOptional()
  @IsIn(TONES)
  tone?: string;

  @IsOptional()
  @IsInt()
  @Min(MIN_DURATION_SECONDS)
  @Max(300)
  durationSeconds?: number;

  @IsOptional()
  @IsString()
  @MaxLength(80)
  styleId?: string;

  @IsOptional()
  @IsString()
  @MaxLength(64)
  projectId?: string;
}

export class SnapshotDto {
  @IsIn(VERSION_ORIGINS)
  origin!: VersionOrigin;

  @IsString()
  @MaxLength(120)
  label!: string;
}

export class UpdateScriptDto {
  @IsOptional()
  @IsString()
  @MaxLength(120)
  title?: string;

  @IsOptional()
  @IsString()
  @MaxLength(64)
  researchId?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(40)
  angleId?: string | null;

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(30)
  @IsString({ each: true })
  factIds?: string[];

  @IsOptional()
  @IsIn(TONES)
  tone?: string;

  @IsOptional()
  @IsInt()
  @Min(MIN_DURATION_SECONDS)
  @Max(300)
  durationSeconds?: number;

  @IsOptional()
  @IsString()
  @MaxLength(80)
  styleId?: string | null;

  /** Validated against the block schema by the service. */
  @IsOptional()
  @IsArray()
  // Without it, implicit conversion turns each block object into `[]` (see createValidationPipe).
  @Type(() => Object)
  blocks?: unknown[];

  @IsOptional()
  @IsObject()
  publish?: Record<string, unknown>;

  @IsOptional()
  @ValidateNested()
  @Type(() => SnapshotDto)
  snapshot?: SnapshotDto;
}

export class RewriteDto {
  @IsString()
  @MinLength(1)
  @MaxLength(40)
  blockId!: string;

  @IsIn(REWRITE_OPS)
  op!: RewriteOp;

  @IsOptional()
  @IsIn(TONES)
  tone?: string;

  @IsOptional()
  @IsString()
  @MaxLength(4000)
  selection?: string;
}

export class ChatDto {
  @IsString()
  @MinLength(1)
  @MaxLength(2000)
  message!: string;
}

export class SaveVersionDto {
  @IsOptional()
  @IsString()
  @MaxLength(120)
  label?: string;
}

export class LinkScriptProjectDto {
  @IsString()
  @MinLength(1)
  @MaxLength(64)
  projectId!: string;
}
