import { wantsEdgeTtsVoice, wantsUserVoice } from './studio-voice-line';

describe('studio-voice-line', () => {
  it('detects edge-tts in Spanish and English', () => {
    expect(wantsEdgeTtsVoice('Voz: edge-tts')).toBe(true);
    expect(wantsEdgeTtsVoice('Voice: edge-tts please')).toBe(true);
    expect(wantsEdgeTtsVoice('Voz: usuario')).toBe(false);
  });

  it('detects user voice confirmation', () => {
    expect(wantsUserVoice('Voz: usuario')).toBe(true);
    expect(wantsUserVoice('Aquí está lo de Sonido. Voz: usuario')).toBe(true);
    expect(wantsUserVoice('Voz: edge-tts')).toBe(false);
  });
});
