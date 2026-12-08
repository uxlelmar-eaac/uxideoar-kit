import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import StudioChat from './StudioChat';

describe('StudioChat scene reference', () => {
  it('prepends the reference text when sending', async () => {
    const onSend = vi.fn(async () => undefined);
    const onClearReference = vi.fn();
    render(
      <StudioChat
        busy={false}
        messages={[]}
        onClearReference={onClearReference}
        onSend={onSend}
        reference={{
          label: 'Escena 1 · 0:00–0:05',
          text: 'Sobre el video: la escena 1.',
        }}
      />,
    );
    fireEvent.change(screen.getByLabelText('Mensaje al agente'), {
      target: { value: 'Hazla más corta' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Enviar' }));
    expect(onSend).toHaveBeenCalledWith(
      'Sobre el video: la escena 1.\n\nHazla más corta',
    );
    expect(onClearReference).toHaveBeenCalled();
  });
});
