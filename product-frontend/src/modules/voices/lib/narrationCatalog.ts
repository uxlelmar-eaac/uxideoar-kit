/** Edge voices every account can narrate with, before any of its own. */
export const NARRATION_VOICES = [
  { id: 'es-MX-DaliaNeural', label: 'Dalia (México)' },
  { id: 'es-MX-JorgeNeural', label: 'Jorge (México)' },
  { id: 'es-ES-ElviraNeural', label: 'Elvira (España)' },
  { id: 'es-ES-AlvaroNeural', label: 'Álvaro (España)' },
] as const;

/** A catalog id or a saved voice of the library (`lib:<uuid>`). */
export type NarrationVoiceId = string;
