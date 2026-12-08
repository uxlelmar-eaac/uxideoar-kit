import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { AiProvider } from '../api/ai-connections.api';
import AiLocalServerFields, { EMPTY_LOCAL_SERVER, localServerInput } from './AiLocalServerFields';

const local = {
  id: 'local',
  name: 'Modelo local',
  authKind: 'local',
  baseUrl: 'http://127.0.0.1:11434/v1',
  defaultModel: 'llama3.1',
} as AiProvider;

describe('AiLocalServerFields', () => {
  it('lets the user point the local model at another machine', () => {
    const onChange = vi.fn();
    render(<AiLocalServerFields onChange={onChange} provider={local} value={EMPTY_LOCAL_SERVER} />);

    const url = screen.getByLabelText('Dirección del servidor');
    expect(url).toHaveAttribute('placeholder', 'http://127.0.0.1:11434/v1');
    fireEvent.change(url, { target: { value: 'http://192.168.0.50:11434/v1' } });
    expect(onChange).toHaveBeenCalledWith({ baseUrl: 'http://192.168.0.50:11434/v1', model: '' });

    fireEvent.change(screen.getByLabelText('Modelo'), { target: { value: 'qwen2.5' } });
    expect(onChange).toHaveBeenLastCalledWith({ baseUrl: '', model: 'qwen2.5' });
  });

  it('sends only the fields the user filled', () => {
    expect(localServerInput({ baseUrl: '  ', model: '' })).toEqual({});
    expect(localServerInput({ baseUrl: ' http://10.0.0.2:1234/v1 ', model: 'phi4' })).toEqual({
      baseUrl: 'http://10.0.0.2:1234/v1',
      model: 'phi4',
    });
  });
});
