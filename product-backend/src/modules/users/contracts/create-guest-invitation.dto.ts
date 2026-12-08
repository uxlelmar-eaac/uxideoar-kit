import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsEmail, IsOptional, IsString } from 'class-validator';

export class CreateGuestInvitationDto {
  @ApiProperty({
    description: 'Email del invitado',
    example: 'guest@ejemplo.com',
  })
  @IsEmail()
  email!: string;

  @ApiPropertyOptional({
    description: 'Nombre de usuario del invitado',
    example: 'guest_user',
  })
  @IsOptional()
  @IsString()
  username?: string;

  @ApiPropertyOptional({
    description: 'Nombre del invitado',
    example: 'Usuario Invitado',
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
}
