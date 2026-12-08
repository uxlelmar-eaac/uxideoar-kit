import { PartialType } from '@nestjs/swagger';
import { CreateUserDto } from './create-user.dto';
import { ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsOptional,
  IsEmail,
  IsString,
  IsBoolean,
  IsIn,
} from 'class-validator';
import { USER_ROLES, type UserRole } from '../../auth/domain/user-role.type';
import { UserPlan } from './user-plan.type';

export class UpdateUserDto extends PartialType(CreateUserDto) {
  @ApiPropertyOptional({
    description: 'Email del usuario (opcional para actualización)',
    example: 'usuario@ejemplo.com',
  })
  @IsOptional()
  @IsEmail()
  email?: string;

  @ApiPropertyOptional({
    description: 'Nombre del usuario (opcional para actualización)',
    example: 'Juan Pérez',
  })
  @IsOptional()
  @IsString()
  name?: string;

  @ApiPropertyOptional({
    description: 'Fecha del último login',
    example: '2024-07-19T12:00:00.000Z',
  })
  @IsOptional()
  lastLoginAt?: Date;

  @ApiPropertyOptional({
    description: 'Nombre de usuario',
    example: 'juanperez',
  })
  @IsOptional()
  @IsString()
  username?: string;

  @ApiPropertyOptional({
    description: 'Contrasena (texto plano o hash bcrypt)',
    example: 'TempPass123!',
  })
  @IsOptional()
  @IsString()
  passwordHash?: string;

  @ApiPropertyOptional({
    description: 'Indica si el email está verificado',
    example: true,
  })
  @IsOptional()
  @IsBoolean()
  isEmailVerified?: boolean;

  @ApiPropertyOptional({
    description: 'Plan de suscripción del usuario',
    example: 'pro_monthly',
    enum: ['free', 'pro_monthly', 'pro_semestral', 'pro_anual'],
  })
  @IsOptional()
  @IsIn(['free', 'pro_monthly', 'pro_semestral', 'pro_anual'])
  plan?: UserPlan;

  @ApiPropertyOptional({
    description: 'Rol del usuario',
    example: 'CLIENT',
    enum: [...USER_ROLES],
  })
  @IsOptional()
  @IsIn(USER_ROLES)
  role?: UserRole;
}
