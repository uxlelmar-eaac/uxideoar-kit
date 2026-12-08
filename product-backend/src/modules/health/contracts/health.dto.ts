import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class HealthResponseDto {
  @ApiProperty({
    example: 'ok',
    enum: ['ok', 'degraded'],
    description: '`ok` con HTTP 200; `degraded` con HTTP 503 (BD caída)',
  })
  status!: string;

  @ApiProperty({ description: 'Resultado del ping a la base de datos' })
  database!: boolean;

  @ApiProperty({
    description:
      'Si ffmpeg, ffprobe y edge-tts corren en esta imagen. No cambia el código HTTP: sin ellos la API sirve, pero no renderiza.',
    example: { ffmpeg: true, ffprobe: true, edgeTts: true },
  })
  render!: { ffmpeg: boolean; ffprobe: boolean; edgeTts: boolean };

  @ApiPropertyOptional({
    description:
      'Servicios de animación y voz (motion, manim, gpu, voiceClone, matte): `off` sin URL, `down` sin respuesta, `up` listo, con las tareas que aceptan. No cambia el código HTTP: sin ellos las escenas se mueven en local.',
    example: {
      motion: { state: 'up', tasks: ['motion-graphics', 'cartoon'] },
      manim: { state: 'off', tasks: [] },
      gpu: { state: 'down', tasks: [] },
      voiceClone: { state: 'up', tasks: ['clone-tts'] },
      matte: { state: 'up', tasks: ['avatar-matte'] },
    },
  })
  sidecars?: Record<
    'motion' | 'manim' | 'gpu' | 'voiceClone' | 'matte',
    { state: 'off' | 'up' | 'down'; tasks: readonly string[] }
  >;

  @ApiProperty({
    description: 'Instante de la comprobación (ISO-8601)',
    example: '2026-07-28T10:00:00.000Z',
  })
  checkedAt!: string;

  @ApiProperty({ description: 'Duración de la comprobación en milisegundos' })
  durationMs!: number;

  @ApiPropertyOptional({
    description: 'Etiqueta opcional normalizada (capa sanitization)',
  })
  detail?: string;
}
