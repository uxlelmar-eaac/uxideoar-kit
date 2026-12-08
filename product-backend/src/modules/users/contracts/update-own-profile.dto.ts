import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsEmail, IsOptional, IsString, Length } from 'class-validator';

/**
 * Campos que un usuario puede cambiar de SU PROPIO perfil.
 * Deliberadamente no expone `role`, `plan`, `passwordHash` ni `isEmailVerified`:
 * el ValidationPipe global (whitelist + forbidNonWhitelisted) rechaza el resto.
 */
export class UpdateOwnProfileDto {
  @ApiPropertyOptional({
    description: 'Nombre de usuario',
    example: 'juanperez',
  })
  @IsOptional()
  @IsString()
  @Length(3, 50)
  username?: string;

  @ApiPropertyOptional({ description: 'Nombre visible', example: 'Juan Pérez' })
  @IsOptional()
  @IsString()
  @Length(1, 120)
  name?: string;

  @ApiPropertyOptional({
    description:
      'Email del usuario. Cambiarlo invalida la verificación previa.',
    example: 'usuario@ejemplo.com',
  })
  @IsOptional()
  @IsEmail()
  @Length(5, 254)
  email?: string;
}
