/** `animating:3/8` from the worker while it turns scene stills into AI clips. */
const ANIMATING = /^animating:(\d+)\/(\d+)$/;

/** Readable stage of a render job, with the clip count while scenes are being animated. */
export function renderStageLabel(stage: string, labels: Readonly<Record<string, string>>): string {
  const animating = ANIMATING.exec(stage);
  if (animating) return `Animando escenas ${animating[1]} de ${animating[2]}`;
  return labels[stage] ?? stage;
}
