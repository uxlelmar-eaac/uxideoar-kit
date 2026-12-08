/**
 * Voice choice line in agent chat (skill VOZ.md contract).
 * Sloth-compatible: `Voz: usuario` | `Voz: edge-tts`.
 */

const EDGE_TTS =
  /\b(?:Voz|Voice)\s*:\s*edge-tts\b/i;
const USER_VOICE =
  /\b(?:Voz|Voice)\s*:\s*usuario\b/i;

/** True when the user asked for synthesis instead of uploading. */
export function wantsEdgeTtsVoice(message: string): boolean {
  return EDGE_TTS.test(message.trim());
}

/** True when the user confirmed their own recording/upload. */
export function wantsUserVoice(message: string): boolean {
  return USER_VOICE.test(message.trim());
}
