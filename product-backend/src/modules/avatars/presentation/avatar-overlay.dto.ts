import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsIn,
  IsNumber,
  IsOptional,
  IsUUID,
  Max,
  Min,
} from 'class-validator';
import { MAX_SEGMENTS } from '../domain/stop-motion.plan';
import {
  OVERLAY_PLACEMENTS,
  OVERLAY_SCALE_MAX,
  OVERLAY_SCALE_MIN,
} from '../infrastructure/avatar-overlay.ffmpeg';

/** Body of `POST /render-jobs/:id/avatar-overlay`. Segments are checked by the domain. */
export class ApplyOverlayDto {
  @IsUUID()
  avatarId!: string;

  @IsOptional()
  @IsIn(OVERLAY_PLACEMENTS)
  placement?: string;

  @IsOptional()
  @IsNumber()
  @Min(OVERLAY_SCALE_MIN)
  @Max(OVERLAY_SCALE_MAX)
  scale?: number;

  @IsOptional()
  @IsBoolean()
  jitter?: boolean;

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(MAX_SEGMENTS)
  segments?: unknown[];
}
