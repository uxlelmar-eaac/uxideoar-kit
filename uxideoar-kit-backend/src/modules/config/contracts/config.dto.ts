import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class ConfigDto {
  @ApiProperty({ example: '/home/usuario/.uxideoar-kit' })
  kitHome!: string;

  @ApiProperty({ example: 3080 })
  uiPort!: number;

  @ApiProperty({ example: '127.0.0.1' })
  bindHost!: string;

  @ApiProperty({ example: ['voz', 'motion'], type: [String] })
  activeProfiles!: string[];

  @ApiProperty({
    example: false,
    description: 'true = construye contra los repos hermanos (desarrollo)',
  })
  localBuild!: boolean;

  @ApiProperty({
    example: true,
    description:
      'true = el .env del stack ya existe (sin secretos en la respuesta)',
  })
  initialized!: boolean;

  @ApiProperty({ example: '0.1.0' })
  version!: string;
}

export class UpdateConfigDto {
  @ApiPropertyOptional({ minimum: 1024, maximum: 65535 })
  uiPort?: number;

  @ApiPropertyOptional({
    description: 'Solo 127.0.0.1 o 0.0.0.0 (LAN, con advertencia en UI)',
  })
  bindHost?: string;

  @ApiPropertyOptional({ type: [String] })
  activeProfiles?: string[];

  @ApiPropertyOptional()
  localBuild?: boolean;
}
