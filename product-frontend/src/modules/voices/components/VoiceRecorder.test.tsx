import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { VoiceRecorder } from './VoiceRecorder';

const renderRecorder = () =>
  render(
    <QueryClientProvider client={new QueryClient()}>
      <VoiceRecorder onRecorded={vi.fn()} onCancel={vi.fn()} />
    </QueryClientProvider>,
  );

describe('VoiceRecorder', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('explains why the microphone is off on plain http over the local network', () => {
    vi.stubGlobal('isSecureContext', false);
    renderRecorder();

    expect(screen.getByText('El micrófono necesita una conexión segura')).toBeInTheDocument();
    expect(screen.getByText(/desde otros dispositivos/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Grabar' })).not.toBeInTheDocument();
  });

  it('offers to record with the phrase to read and the time limit on a secure page', () => {
    vi.stubGlobal('isSecureContext', true);
    vi.stubGlobal('MediaRecorder', class {});
    vi.stubGlobal('navigator', { ...navigator, mediaDevices: { getUserMedia: vi.fn() } });
    renderRecorder();

    expect(screen.getByRole('button', { name: 'Grabar' })).toBeInTheDocument();
    expect(screen.getByText(/Hoy quiero contarte una historia breve/)).toBeInTheDocument();
    expect(screen.getByTestId('voice-recorder-clock')).toHaveTextContent('0:00 / 0:20');
    expect(screen.getByText(/Se detiene sola a los 20 s/)).toBeInTheDocument();
  });
});
