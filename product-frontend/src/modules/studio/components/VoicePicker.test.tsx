import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import VoicePicker from './VoicePicker';

vi.mock('@/modules/voices/hooks/useNarrationVoices', () => ({
  useNarrationVoices: () => ({
    options: [
      { value: 'es-MX-JorgeNeural', label: 'Jorge (México)' },
      { value: 'clone:1', label: 'Mi voz · clonada' },
    ],
  }),
}));

describe('VoicePicker', () => {
  it('lists library voices under Voz and recorded audios under Narración propia', () => {
    render(
      <VoicePicker
        audioOptions={[{ id: 54, name: 'grabacion-de-voz.mp3' }]}
        enabled
        narrationAssetId={null}
        onEnabledChange={() => {}}
        onNarrationChange={() => {}}
        onVoiceChange={() => {}}
        voiceId="es-MX-JorgeNeural"
      />,
    );

    expect(screen.getByLabelText('Voz')).toHaveTextContent('Mi voz · clonada');
    const own = screen.getByLabelText('Narración propia');
    expect(own).toHaveTextContent('grabacion-de-voz.mp3');
    // The empty choice no longer claims a catalog voice: the chosen voice may be a clone.
    expect(own).toHaveTextContent('Sin audio propio: narra la voz elegida');
    expect(own).not.toHaveTextContent('Voz del catálogo');
  });
});
