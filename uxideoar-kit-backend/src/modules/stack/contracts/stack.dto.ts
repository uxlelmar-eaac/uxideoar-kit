import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class StackActionDto {
  @ApiPropertyOptional({ example: '2026-12-07T10:00:00.000Z' })
  uiUrl?: string;

  @ApiProperty({ example: '2026-12-07T10:00:00.000Z' })
  timestamp!: string;

  @ApiPropertyOptional({
    description: 'Solo en el PRIMER inicio: credenciales del ROOT generado',
  })
  initialRootCredentials?: { email: string; password: string };

  @ApiPropertyOptional({
    type: [String],
    description: 'Imágenes descargadas en update',
  })
  pulledImages?: string[];
}

export class ContainerSummaryDto {
  @ApiProperty({ example: 'uxideoar-kit-backend' })
  name!: string;

  @ApiProperty({ example: 'running' })
  state!: string;

  @ApiPropertyOptional({ example: 'healthy' })
  health?: string;
}

export class StackStatusDto {
  @ApiProperty({ example: true })
  running!: boolean;

  @ApiProperty({ example: 'http://127.0.0.1:3080' })
  uiUrl!: string;

  @ApiProperty({ type: [ContainerSummaryDto] })
  containers!: ContainerSummaryDto[];

  @ApiPropertyOptional({
    example: {
      database: true,
      render: { ffmpeg: true, ffprobe: true, edgeTts: true },
    },
  })
  backendHealth?: Record<string, unknown> | null;

  @ApiProperty({ type: [String] })
  activeProfiles!: string[];

  @ApiProperty({ example: '0.1.0' })
  version!: string;
}

export class StartStackDto {
  @ApiPropertyOptional({
    type: [String],
    description: 'Perfiles a activar en este arranque',
  })
  profiles?: string[];

  @ApiPropertyOptional({
    description: 'Construye las imágenes contra los repos hermanos',
  })
  localBuild?: boolean;
}

export class ResetDataDto {
  @ApiProperty({ example: 'BORRAR DATOS' })
  confirmPhrase!: string;

  @ApiPropertyOptional({ default: true })
  keepRootUser?: boolean;
}

export class UninstallDto {
  @ApiProperty({ example: 'DESINSTALAR' })
  confirmPhrase!: string;

  @ApiPropertyOptional()
  purgeData?: boolean;

  @ApiPropertyOptional()
  purgeImages?: boolean;
}
