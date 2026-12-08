import { IsString, Matches, MaxLength, MinLength } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';
import {
  MAX_PASSWORD_LENGTH,
  MIN_PASSWORD_LENGTH,
  STRONG_PASSWORD_MESSAGE,
  STRONG_PASSWORD_REGEX,
} from '../../../common/domain/password-policy';

export class ChangePasswordDto {
  @ApiProperty({
    description: 'Contraseña actual',
    example: 'OldPassw0rd!2024',
  })
  @IsString()
  @MaxLength(MAX_PASSWORD_LENGTH)
  currentPassword!: string;

  @ApiProperty({
    description: `Nueva contraseña (mínimo ${MIN_PASSWORD_LENGTH} caracteres, con mayúscula, minúscula, dígito y símbolo)`,
    example: 'NuevaPassw0rd!2024',
  })
  @IsString()
  @MinLength(MIN_PASSWORD_LENGTH)
  @MaxLength(MAX_PASSWORD_LENGTH)
  @Matches(STRONG_PASSWORD_REGEX, { message: STRONG_PASSWORD_MESSAGE })
  newPassword!: string;

  @ApiProperty({
    description: 'Confirmación de la nueva contraseña',
    example: 'NuevaPassw0rd!2024',
  })
  @IsString()
  @MinLength(MIN_PASSWORD_LENGTH)
  @MaxLength(MAX_PASSWORD_LENGTH)
  @Matches(STRONG_PASSWORD_REGEX, { message: STRONG_PASSWORD_MESSAGE })
  confirmNewPassword!: string;
}
