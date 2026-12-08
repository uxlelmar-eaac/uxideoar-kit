import { ApiProperty } from '@nestjs/swagger';
import { IsEmail, Length } from 'class-validator';

export class RequestEmailVerificationDto {
  @ApiProperty({
    description: 'Email al que enviar el código de verificación',
    example: 'usuario@ejemplo.com',
  })
  @IsEmail()
  @Length(5, 254)
  email!: string;
}
