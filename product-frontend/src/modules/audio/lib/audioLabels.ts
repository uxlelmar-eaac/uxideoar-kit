import { NARRATION_VOICES } from '@/modules/studio/components/VoicePicker';
import type { AudioEngine, AudioTrackStatus, AudioTrackSummary, AudioVersionOrigin } from '../api/audio-tracks.api';

export const AUDIO_LIST_HREF = '/app/studio/voz-y-musica';
export const audioTrackHref = (id: string) => `${AUDIO_LIST_HREF}/${id}`;

export const AUDIO_STATUS_LABEL: Record<AudioTrackStatus, string> = {
  DRAFT: 'Sin mezclar',
  GENERATING: 'Generando…',
  READY: 'Lista para el video',
  FAILED: 'Falló',
};

export const ENGINE_OPTIONS: Array<{ value: AudioEngine; label: string; hint: string }> = [
  { value: 'edge', label: 'edge-tts (gratis)', hint: 'Voces neuronales gratuitas; sin efectos ni música generada.' },
  { value: 'elevenlabs', label: 'ElevenLabs', hint: 'Voces del sistema, clonadas o diseñadas; música y efectos con IA.' },
];

export const EDGE_VOICES = NARRATION_VOICES;
export const DEFAULT_EDGE_VOICE = 'es-MX-JorgeNeural';

export const VERSION_ORIGIN_LABEL: Record<AudioVersionOrigin, string> = {
  manual: 'Guardada a mano',
  generate: 'Antes de generar',
  restore: 'Antes de restaurar',
};

/** `1:05`, or `12.4 s` under a minute. */
export function formatMs(ms: number): string {
  const seconds = Math.max(0, ms) / 1000;
  if (seconds < 60) return `${seconds.toFixed(1)} s`;
  const whole = Math.round(seconds);
  return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, '0')}`;
}

export function audioTrackSubtitle(track: AudioTrackSummary): string {
  return [
    AUDIO_STATUS_LABEL[track.status],
    `${track.narratedCount}/${track.blockCount} bloques narrados`,
    track.lengthMs > 0 ? formatMs(track.lengthMs) : null,
    track.hasMusic ? 'con música' : null,
    track.effectCount > 0 ? `${track.effectCount} efectos` : null,
  ]
    .filter(Boolean)
    .join(' · ');
}

/** Same marks the server reads: `[pausa 1s]`, `[pausa 400ms]` and `*palabra*`. */
export const PAUSE_MARK = '[pausa 1s]';
export const plainNarration = (text: string): string =>
  text
    .replace(/\[pausa\s+[\d.,]+\s*(?:ms|s)?\]/gi, ' ')
    .replace(/\*([^*\n]+)\*/g, '$1')
    .replace(/\s+/g, ' ')
    .trim();

export function downloadText(fileName: string, text: string, type = 'text/plain'): void {
  const url = URL.createObjectURL(new Blob([text], { type: `${type};charset=utf-8` }));
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  link.click();
  URL.revokeObjectURL(url);
}
