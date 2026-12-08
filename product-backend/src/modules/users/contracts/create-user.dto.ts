import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsEmail, IsIn, IsOptional, IsString } from 'class-validator';
import { USER_ROLES, type UserRole } from '../../auth/domain/user-role.type';
import { UserPlan } from './user-plan.type';

export class CreateUserDto {
  @ApiProperty({
    description: 'Email del usuario',
    example: 'usuario@ejemplo.com',
  })
  @IsEmail()
  email!: string;

  @ApiPropertyOptional({
    description: 'Nombre de usuario (username)',
    example: 'juanperez',
  })
  @IsOptional()
  @IsString()
  username?: string;

  @ApiPropertyOptional({
    description: 'Nombre del usuario',
    example: 'Juan Pérez',
  })
  @IsOptional()
  @IsString()
  name?: string;

  @ApiPropertyOptional({
    description:
      'Contrasena temporal (texto plano o hash bcrypt). Si llega en texto plano, el backend la hashea automaticamente.',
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
  isEmailVerified?: boolean;

  @ApiPropertyOptional({
    description: 'Plan de suscripción del usuario',
    example: 'free',
    enum: ['free', 'pro_monthly', 'pro_semestral', 'pro_anual'],
  })
  @IsOptional()
  @IsIn(['free', 'pro_monthly', 'pro_semestral', 'pro_anual'])
  plan?: UserPlan;

  @ApiProperty({
    description: 'Rol del usuario',
    example: 'CLIENT',
    enum: [...USER_ROLES],
  })
  @IsIn(USER_ROLES)
  role: UserRole = 'CLIENT';
}
