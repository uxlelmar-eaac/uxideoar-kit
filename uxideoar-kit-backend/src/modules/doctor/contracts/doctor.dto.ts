import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export type DoctorCheckStatus = 'ok' | 'warning' | 'error' | 'off';

export class DoctorCheckDto {
  @ApiProperty({ example: 'docker_cli' })
  id!: string;

  @ApiProperty({ example: 'Docker CLI' })
  label!: string;

  @ApiProperty({ enum: ['ok', 'warning', 'error', 'off'] })
  status!: DoctorCheckStatus;

  @ApiProperty({
    example: true,
    description: 'Un `error` en un check required hace que ready sea false',
  })
  required!: boolean;

  @ApiProperty({ example: 'Docker 27.3.1 responde correctamente.' })
  detail!: string;

  @ApiPropertyOptional({
    example:
      'Instala Docker Desktop desde https://www.docker.com/products/docker-desktop/',
  })
  remediation?: string;
}

export type HardwareTier = 'basic' | 'standard' | 'pro' | 'gpu';

export class HardwareProfileDto {
  @ApiProperty({ enum: ['basic', 'standard', 'pro', 'gpu'] })
  tier!: HardwareTier;

  @ApiProperty({ example: 8 })
  cpuCores!: number;

  @ApiProperty({ example: 16 })
  ramGb!: number;

  @ApiProperty({ example: 80.5 })
  diskFreeGb!: number;

  @ApiProperty({ enum: ['nvidia', 'apple', 'none'] })
  gpuVendor!: 'nvidia' | 'apple' | 'none';

  @ApiProperty({ type: [String], example: ['worker', 'motion', 'manim'] })
  recommendedProfiles!: string[];

  @ApiProperty({ example: 'fast' })
  ffmpegPreset!: 'veryfast' | 'fast' | 'medium';

  @ApiProperty({ example: 'libx264' })
  ffmpegEncoder!: 'libx264' | 'h264_nvenc' | 'h264_videotoolbox';

  @ApiProperty({ example: 1 })
  concurrency!: 1 | 2;

  @ApiProperty({ example: 'Equipo estándar: motion y manim recomendados.' })
  summary!: string;
}

export class DoctorReportDto {
  @ApiProperty({ example: true })
  ready!: boolean;

  @ApiProperty({ type: [DoctorCheckDto] })
  checks!: DoctorCheckDto[];

  @ApiPropertyOptional({ type: HardwareProfileDto })
  hardware?: HardwareProfileDto;

  @ApiProperty({ example: '2026-12-07T10:00:00.000Z' })
  checkedAt!: string;
}
