import {
  IsArray,
  IsBoolean,
  IsIn,
  IsOptional,
  IsString,
} from 'class-validator';

/**
 * Cuerpo de PUT /theme/me/sidebar.
 * Todo es opcional; lo ausente conserva su valor y lo no reconocido lo
 * descarta `sanitizeSidebarPreferences` (doble red: DTO + policy).
 */
export class UpdateSidebarDto {
  @IsOptional()
  @IsIn(['left', 'right', 'top', 'bottom'])
  position?: string;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  linkOrder?: string[];

  @IsOptional()
  @IsBoolean()
  hidden?: boolean;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  collapsedGroups?: string[];
}
