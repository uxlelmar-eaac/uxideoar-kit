function formatClock(seconds: number): string {
  const whole = Math.max(0, Math.floor(seconds));
  const mins = Math.floor(whole / 60);
  const secs = whole % 60;
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}

/** Builds the Sloth-style scene reference line prepended to the next agent message. */
export function buildSceneChatReference(input: {
  index: number;
  text: string;
  startSeconds: number;
  endSeconds: number;
}): { label: string; text: string } {
  const mark = input.index + 1;
  const excerpt = input.text.trim().slice(0, 120) || '(sin texto)';
  const from = formatClock(input.startSeconds);
  const to = formatClock(input.endSeconds);
  return {
    label: `Escena ${mark} · ${from}–${to}`,
    text: `Sobre el video: la escena ${mark}, de ${from} a ${to}. Texto: «${excerpt}».`,
  };
}

export { sceneSpanSeconds } from './sceneTiming';
