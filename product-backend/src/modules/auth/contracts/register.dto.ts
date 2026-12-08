import {
  IsEmail,
  IsOptional,
  IsString,
  Length,
  Matches,
  MaxLength,
  MinLength,
} from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  MAX_PASSWORD_LENGTH,
  MIN_PASSWORD_LENGTH,
  STRONG_PASSWORD_MESSAGE,
  STRONG_PASSWORD_REGEX,
} from '../../../common/domain/password-policy';

export class RegisterDto {
  @ApiProperty({
    description: 'Email del usuario',
    example: 'usuario@ejemplo.com',
  })
  @IsEmail()
  @Length(5, 254)
  email!: string;

  @ApiProperty({
    description: `Contraseña (mínimo ${MIN_PASSWORD_LENGTH} caracteres, con mayúscula, minúscula, dígito y símbolo)`,
    example: 'Passw0rd!Segura',
  })
  @IsString()
  @MinLength(MIN_PASSWORD_LENGTH)
  @MaxLength(MAX_PASSWORD_LENGTH)
  @Matches(STRONG_PASSWORD_REGEX, { message: STRONG_PASSWORD_MESSAGE })
  password!: string;

  @ApiPropertyOptional({
    description: 'Nombre de usuario opcional',
    example: 'juan_perez',
  })
  @IsOptional()
  @IsString()
  @Length(3, 50)
  username?: string;
}
