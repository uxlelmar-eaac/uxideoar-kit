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

export class DoctorReportDto {
  @ApiProperty({ example: true })
  ready!: boolean;

  @ApiProperty({ type: [DoctorCheckDto] })
  checks!: DoctorCheckDto[];

  @ApiProperty({ example: '2026-12-07T10:00:00.000Z' })
  checkedAt!: string;
}
