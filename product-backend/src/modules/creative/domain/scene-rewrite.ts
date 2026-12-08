/** Rewriting one scene: the model sees its neighbours so the story still flows. */
export interface SceneRewriteInput {
  readonly topic: string;
  readonly scenes: readonly string[];
  readonly index: number;
  readonly instruction?: string;
  /** Audience, structure and closing lines of the project niche. */
  readonly guidance?: string;
}

export const MAX_SCENE_CHARS = 600;

export const buildSceneRewritePrompt = (
  input: SceneRewriteInput,
): { system: string; user: string } => {
  const current = input.scenes[input.index] ?? '';
  const before = input.scenes[input.index - 1];
  const after = input.scenes[input.index + 1];
  return {
    system:
      'Eres guionista de videos cortos en español neutro de México. Reescribes una sola escena narrada. ' +
      'Respondes solo con el nuevo texto de la escena: un párrafo, sin comillas, sin títulos y sin markdown.',
    user:
      `Tema del video: ${input.topic}\n` +
      (input.guidance ? `${input.guidance}\n` : '') +
      (before
        ? `Escena anterior: ${before}\n`
        : 'Es la primera escena: debe enganchar.\n') +
      `Escena a reescribir (${input.index + 1} de ${input.scenes.length}): ${current}\n` +
      (after
        ? `Escena siguiente: ${after}\n`
        : 'Es la última escena: debe cerrar.\n') +
      `Pedido: ${input.instruction?.trim() || 'Hazla más clara y con mejor ritmo, con una extensión parecida.'}\n` +
      'Conserva las citas entre corchetes como [1] si el dato se mantiene.',
  };
};

/** One clean paragraph, never empty, never longer than a scene can show. */
export const cleanSceneReply = (raw: string): string | null => {
  const text = raw
    .replace(/```[a-zA-Z]*\n?/g, '')
    .replace(/```/g, '')
    .replace(/^\s*(escena[^:]*:)\s*/i, '')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/^["«“](.*)["»”]$/, '$1')
    .trim();
  if (!text) return null;
  if (text.length <= MAX_SCENE_CHARS) return text;
  const cut = text.slice(0, MAX_SCENE_CHARS);
  const stop = cut.lastIndexOf('. ');
  return stop > 0 ? cut.slice(0, stop + 1) : cut;
};
