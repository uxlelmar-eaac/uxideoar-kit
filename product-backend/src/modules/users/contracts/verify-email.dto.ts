import { ApiProperty } from '@nestjs/swagger';
import { IsEmail, IsNumberString, IsString, Length } from 'class-validator';

export class VerifyEmailDto {
  @ApiProperty({
    description: 'Email a verificar',
    example: 'usuario@ejemplo.com',
  })
  @IsEmail()
  @Length(5, 254)
  email!: string;

  @ApiProperty({
    description: 'Código de verificación de 6 dígitos',
    example: '123456',
  })
  @IsString()
  @IsNumberString()
  @Length(6, 6)
  code!: string;
}
