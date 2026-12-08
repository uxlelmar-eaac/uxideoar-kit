import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { AiProvider } from '../api/ai-connections.api';
import AiConnectionsPanel from './AiConnectionsPanel';

const openai: AiProvider = {
  id: 'openai',
  name: 'OpenAI',
  description: 'Modelos de OpenAI.',
  authKind: 'api_key',
  baseUrl: 'https://api.openai.com/v1',
  verifyPath: '/models',
  keyPrefix: 'sk-',
  docsUrl: 'https://platform.openai.com',
  defaultModel: 'gpt-4o-mini',
  connected: false,
  status: null,
  model: null,
  keyHint: null,
  lastError: null,
  scriptSelection: null,
  scriptSlotSaved: false,
  imageSelection: null,
  oauthAccount: null,
  oauthReady: false,
};

let catalog: AiProvider[] = [openai];
const connect = vi.fn().mockResolvedValue(openai);
const verify = vi.fn().mockResolvedValue({ status: 'INVALID', message: 'El proveedor respondió 401.' });
const mutation = (mutateAsync: unknown) => ({ mutateAsync, isPending: false, variables: undefined });

vi.mock('../hooks/useAiConnections', () => ({
  useAiProvidersQuery: () => ({ data: catalog, isLoading: false, error: null }),
  useConnectAiProviderMutation: () => mutation(connect),
  useVerifyAiProviderMutation: () => mutation(verify),
  useDisconnectAiProviderMutation: () => mutation(vi.fn()),
  useAssignAiScriptSlotMutation: () => mutation(vi.fn()),
  useStartAiOAuthMutation: () => mutation(vi.fn()),
}));

const idle = { data: undefined, isLoading: false, error: null };
vi.mock('@/modules/creative/hooks/useCreative', () => ({ usePresenterCapabilities: () => idle }));
vi.mock('@/modules/voices/hooks/useVoiceLibrary', () => ({ useVoiceEngine: () => idle }));
vi.mock('@/modules/research/hooks/useResearch', () => ({ useSearchEngines: () => idle }));

describe('AiConnectionsPanel', () => {
  it('proves a new key right after saving it and says when it does not work', async () => {
    render(
      <QueryClientProvider client={new QueryClient()}>
        <AiConnectionsPanel />
      </QueryClientProvider>,
    );

    fireEvent.change(screen.getByPlaceholderText(/sk-/), { target: { value: 'sk-invalida' } });
    fireEvent.click(screen.getByRole('button', { name: 'Conectar' }));

    await waitFor(() => expect(verify).toHaveBeenCalledWith('openai'));
    expect(connect).toHaveBeenCalledWith({ providerId: 'openai', input: { apiKey: 'sk-invalida' } });
    expect(await screen.findByText('El proveedor respondió 401.')).toBeInTheDocument();
  });

  it('never offers a search key to write scripts', () => {
    catalog = [
      { ...openai, id: 'tavily', name: 'Tavily', capability: 'search', connected: true, status: 'OK', keyHint: '••••' },
      { ...openai, connected: true, status: 'OK', keyHint: '••••' },
    ];
    render(
      <QueryClientProvider client={new QueryClient()}>
        <AiConnectionsPanel />
      </QueryClientProvider>,
    );

    expect(screen.getAllByRole('button', { name: 'Usar para guiones' })).toHaveLength(1);
  });

  it('filters the connections by what they make from the color legend', () => {
    catalog = [openai, { ...openai, id: 'deepseek', name: 'DeepSeek' }];
    render(
      <QueryClientProvider client={new QueryClient()}>
        <AiConnectionsPanel />
      </QueryClientProvider>,
    );

    expect(screen.getByText('DeepSeek')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Imagen/ }));
    expect(screen.queryByText('DeepSeek')).toBeNull();
    expect(screen.getByText('OpenAI')).toBeInTheDocument();
    expect(screen.getByText('GPU de Uxideoar')).toBeInTheDocument();
    expect(screen.queryByText('Clonación de voz')).toBeNull();
  });
});
