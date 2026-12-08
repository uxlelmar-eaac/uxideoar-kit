import type { ScriptConnectionChoice } from '../domain/ai-provider';
import { findAiProvider } from '../domain/ai-provider.catalog';
import type { AiConnectionRecord } from '../infrastructure/ai-connection.repository';
import { toProviderView } from './ai-connection.view';

const row = (overrides: Partial<AiConnectionRecord>): AiConnectionRecord => ({
  providerId: 'local',
  mode: 'key',
  secretCipher: null,
  baseUrl: 'http://192.168.0.50:11434/v1',
  model: 'qwen2.5',
  status: 'OK',
  scriptSlot: false,
  lastVerifiedAt: null,
  lastError: null,
  accessCipher: null,
  accessExpiresAt: null,
  oauthSubject: null,
  ...overrides,
});

const NO_SCRIPT_CHOICE: ScriptConnectionChoice = { kind: 'none' };

describe('toProviderView', () => {
  it('shows where the user pointed the local model, not the catalog default', () => {
    const local = findAiProvider('local')!;
    const view = toProviderView(
      local,
      [row({})],
      NO_SCRIPT_CHOICE,
      null,
      false,
    );
    expect(view.baseUrl).toBe('http://192.168.0.50:11434/v1');
    expect(view.model).toBe('qwen2.5');
    expect(view.keyHint).toBeNull();
  });

  it('keeps the catalog address for a local model not connected yet', () => {
    const local = findAiProvider('local')!;
    expect(
      toProviderView(local, [], NO_SCRIPT_CHOICE, null, false).baseUrl,
    ).toBe(local.baseUrl);
  });

  it('never replaces the address of a hosted provider', () => {
    const openai = findAiProvider('openai')!;
    const view = toProviderView(
      openai,
      [
        row({
          providerId: 'openai',
          baseUrl: 'http://evil.test/v1',
          secretCipher: 'x',
        }),
      ],
      NO_SCRIPT_CHOICE,
      null,
      false,
    );
    expect(view.baseUrl).toBe(openai.baseUrl);
    expect(view.keyHint).toBe('••••');
  });
});
